//! VaultCore — multi-wallet logic, testable without WebView.
//! Each wallet is an encrypted keystore file (<name>.qxv) in the app dir.
//! Keys live only in this Rust process; the UI sees addresses and envelopes.

use qxv_keystore::{decrypt_seed, encrypt_seed};
use qxv_pqc::{hybrid_verify, random_seed, vk_hash, HybridKeyPair, HybridSignature, TxPayload};
use serde::Serialize;
use std::path::{Path, PathBuf};

#[derive(Clone, Serialize)]
pub struct WalletInfo {
    pub name: String,
    pub address: String,
}

pub struct VaultCore {
    dir: PathBuf,
    current: Option<String>,
    key: Option<HybridKeyPair>,
    nonce: u64,
}

fn hex_encode(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn hex_decode(s: &str) -> Result<Vec<u8>, String> {
    if !s.len().is_multiple_of(2) {
        return Err("odd hex length".to_string());
    }
    let mut out = Vec::with_capacity(s.len() / 2);
    for chunk in s.as_bytes().chunks(2) {
        let pair = std::str::from_utf8(chunk).map_err(|_| "invalid hex".to_string())?;
        out.push(u8::from_str_radix(pair, 16).map_err(|_| "invalid hex".to_string())?);
    }
    Ok(out)
}

fn valid_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 24
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
}

impl VaultCore {
    pub fn new(dir: PathBuf) -> Self {
        Self {
            dir,
            current: None,
            key: None,
            nonce: 0,
        }
    }

    fn path_of(&self, name: &str) -> PathBuf {
        self.dir.join(format!("{name}.qxv"))
    }

    pub fn list_wallets(&self) -> Vec<WalletInfo> {
        let mut out = Vec::new();
        if let Ok(rd) = std::fs::read_dir(&self.dir) {
            for entry in rd.flatten() {
                let p = entry.path();
                if p.extension().and_then(|e| e.to_str()) != Some("qxv") {
                    continue;
                }
                if let Some(stem) = p.file_stem().and_then(|s| s.to_str()) {
                    if let Ok(blob) = std::fs::read(&p) {
                        // Address derives from vk; store sidecar to avoid decrypting.
                        let addr = std::fs::read_to_string(self.dir.join(format!("{stem}.addr")))
                            .unwrap_or_default()
                            .trim()
                            .to_string();
                        if !addr.is_empty() && blob.len() == 106 {
                            out.push(WalletInfo {
                                name: stem.to_string(),
                                address: addr,
                            });
                        }
                    }
                }
            }
        }
        out.sort_by(|a, b| a.name.cmp(&b.name));
        out
    }

    pub fn has_wallet(&self) -> bool {
        !self.list_wallets().is_empty()
    }

    pub fn is_unlocked(&self) -> bool {
        self.key.is_some()
    }

    pub fn current(&self) -> Option<String> {
        self.current.clone()
    }

    pub fn address(&self) -> Option<String> {
        self.list_wallets()
            .iter()
            .find(|w| Some(&w.name) == self.current.as_ref())
            .map(|w| w.address.clone())
    }

    pub fn create(&mut self, name: &str, password: &str) -> Result<String, String> {
        if !valid_name(name) {
            return Err("name: 1-24 chars, letters/digits/_/-".to_string());
        }
        if self.path_of(name).exists() {
            return Err(format!("wallet '{name}' already exists"));
        }
        if password.len() < 8 {
            return Err("password must be at least 8 characters".to_string());
        }
        std::fs::create_dir_all(&self.dir).map_err(|e| e.to_string())?;
        let seed = random_seed();
        let kp = HybridKeyPair::from_seed(&seed);
        let addr = hex_encode(&vk_hash(&kp.pq_verifying_key_bytes()));
        std::fs::write(self.path_of(name), encrypt_seed(&seed, password))
            .map_err(|e| e.to_string())?;
        std::fs::write(self.dir.join(format!("{name}.addr")), &addr).map_err(|e| e.to_string())?;
        self.key = Some(kp);
        self.current = Some(name.to_string());
        self.nonce = 0;
        Ok(addr)
    }

    pub fn unlock(&mut self, name: &str, password: &str) -> Result<String, String> {
        let blob =
            std::fs::read(self.path_of(name)).map_err(|_| format!("wallet '{name}' not found"))?;
        let seed = decrypt_seed(&blob, password)
            .map_err(|_| "wrong password or corrupted wallet".to_string())?;
        let kp = HybridKeyPair::from_seed(&seed);
        let addr = hex_encode(&vk_hash(&kp.pq_verifying_key_bytes()));
        std::fs::write(self.dir.join(format!("{name}.addr")), &addr).map_err(|e| e.to_string())?;
        self.key = Some(kp);
        self.current = Some(name.to_string());
        self.nonce = 0;
        Ok(addr)
    }

    pub fn switch(&mut self, name: &str) {
        if self.current.as_deref() == Some(name) {
            return;
        }
        self.key = None;
        self.current = None;
        self.nonce = 0;
    }

    pub fn lock(&mut self) {
        self.key = None;
        self.nonce = 0;
    }

    /// Re-export the seed with the password (L3 gate is in the UI).
    pub fn export_seed(&self, name: &str, password: &str) -> Result<String, String> {
        let blob =
            std::fs::read(self.path_of(name)).map_err(|_| format!("wallet '{name}' not found"))?;
        let seed = decrypt_seed(&blob, password).map_err(|_| "wrong password".to_string())?;
        Ok(hex_encode(&seed))
    }

    pub fn import_seed(
        &mut self,
        name: &str,
        seed_hex: &str,
        password: &str,
    ) -> Result<String, String> {
        if !valid_name(name) {
            return Err("bad wallet name".to_string());
        }
        if self.path_of(name).exists() {
            return Err(format!("wallet '{name}' already exists"));
        }
        if password.len() < 8 {
            return Err("password must be at least 8 characters".to_string());
        }
        let bytes = hex_decode(seed_hex).map_err(|_| "seed must be 64 hex chars".to_string())?;
        let seed: [u8; 32] = bytes
            .try_into()
            .map_err(|_| "seed must be 32 bytes".to_string())?;
        std::fs::create_dir_all(&self.dir).map_err(|e| e.to_string())?;
        let kp = HybridKeyPair::from_seed(&seed);
        let addr = hex_encode(&vk_hash(&kp.pq_verifying_key_bytes()));
        std::fs::write(self.path_of(name), encrypt_seed(&seed, password))
            .map_err(|e| e.to_string())?;
        std::fs::write(self.dir.join(format!("{name}.addr")), &addr).map_err(|e| e.to_string())?;
        self.key = Some(kp);
        self.current = Some(name.to_string());
        self.nonce = 0;
        Ok(addr)
    }

    pub fn change_password(&self, name: &str, old: &str, new: &str) -> Result<(), String> {
        if new.len() < 8 {
            return Err("new password must be at least 8 characters".to_string());
        }
        let blob =
            std::fs::read(self.path_of(name)).map_err(|_| format!("wallet '{name}' not found"))?;
        let seed = decrypt_seed(&blob, old).map_err(|_| "wrong current password".to_string())?;
        std::fs::write(self.path_of(name), encrypt_seed(&seed, new)).map_err(|e| e.to_string())
    }

    pub fn keystore_bytes(&self, name: &str) -> Result<Vec<u8>, String> {
        std::fs::read(self.path_of(name)).map_err(|_| format!("wallet '{name}' not found"))
    }

    pub fn sign(
        &mut self,
        to: &str,
        amount: u128,
        body: &str,
        now_secs: u64,
    ) -> Result<String, String> {
        let kp = self
            .key
            .as_ref()
            .ok_or_else(|| "wallet is locked".to_string())?;
        let to_arr: [u8; 32] = hex_decode(to)?
            .try_into()
            .map_err(|_| "to must be 64 hex chars".to_string())?;
        let from = vk_hash(&kp.pq_verifying_key_bytes());
        let deadline = now_secs + 3600;
        let payload = TxPayload {
            chain_id: 1,
            from_vk_hash: from,
            to: to_arr,
            amount,
            nonce: self.nonce,
            deadline,
            body: body.as_bytes(),
        };
        let sig = kp.sign(&payload.signing_bytes());
        let envelope = serde_json::json!({
            "chain_id": 1, "nonce": self.nonce, "deadline": deadline,
            "amount": amount.to_string(),
            "from": hex_encode(&from), "to": to, "body": hex_encode(body.as_bytes()),
            "pq_vk": hex_encode(&kp.pq_verifying_key_bytes()),
            "ed_vk": hex_encode(&kp.ed_verifying_key_bytes()),
            "pq_sig": hex_encode(&sig.pq), "ed_sig": hex_encode(&sig.ed),
        });
        self.nonce += 1;
        serde_json::to_string(&envelope).map_err(|e| e.to_string())
    }

    pub fn verify(envelope: &str) -> Result<String, String> {
        let v: serde_json::Value =
            serde_json::from_str(envelope).map_err(|e| format!("json: {e}"))?;
        let field = |k: &str| -> Result<String, String> {
            v.get(k)
                .and_then(|x| x.as_str())
                .map(str::to_string)
                .ok_or_else(|| format!("missing field {k}"))
        };
        let num = |k: &str| -> Result<u64, String> {
            v.get(k)
                .and_then(|x| x.as_u64())
                .ok_or_else(|| format!("missing number {k}"))
        };
        let chain_id = num("chain_id")?;
        let nonce = num("nonce")?;
        let deadline = num("deadline")?;
        let amount: u128 = field("amount")?
            .parse()
            .map_err(|_| "bad amount".to_string())?;
        let to: [u8; 32] = hex_decode(&field("to")?)?
            .try_into()
            .map_err(|_| "bad to".to_string())?;
        let from: [u8; 32] = hex_decode(&field("from")?)?
            .try_into()
            .map_err(|_| "bad from".to_string())?;
        let body = hex_decode(&field("body")?)?;
        let pq_vk = hex_decode(&field("pq_vk")?)?;
        let ed_vk = hex_decode(&field("ed_vk")?)?;
        let pq_sig = hex_decode(&field("pq_sig")?)?;
        let ed_sig: [u8; 64] = hex_decode(&field("ed_sig")?)?
            .try_into()
            .map_err(|_| "bad ed_sig".to_string())?;
        if vk_hash(&pq_vk) != from {
            return Ok("INVALID (from mismatch)".to_string());
        }
        let payload = TxPayload {
            chain_id,
            from_vk_hash: from,
            to,
            amount,
            nonce,
            deadline,
            body: &body,
        };
        let sig = HybridSignature {
            pq: pq_sig,
            ed: ed_sig,
        };
        if hybrid_verify(&pq_vk, &ed_vk, &payload.signing_bytes(), &sig) {
            Ok("VALID".to_string())
        } else {
            Ok("INVALID".to_string())
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const PW: &str = "vault test password";

    fn tmpdir(tag: &str) -> PathBuf {
        let mut p = std::env::temp_dir();
        p.push(format!("qxv-vault-test-{tag}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&p);
        p
    }

    #[test]
    fn create_lock_unlock_sign_verify() {
        let d = tmpdir("flow");
        let mut v = VaultCore::new(d.clone());
        let addr = v.create("main", PW).unwrap();
        assert_eq!(addr.len(), 64);
        assert!(v.is_unlocked());
        v.lock();
        assert!(!v.is_unlocked());
        assert_eq!(v.unlock("main", PW).unwrap(), addr);
        let env = v
            .sign(&"ab".repeat(32), 500, "memo", 1_800_000_000)
            .unwrap();
        assert_eq!(VaultCore::verify(&env).unwrap(), "VALID");
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn multi_wallets_list_switch() {
        let d = tmpdir("multi");
        let mut v = VaultCore::new(d.clone());
        v.create("main", PW).unwrap();
        v.create("trading", PW).unwrap();
        let list = v.list_wallets();
        assert_eq!(list.len(), 2);
        assert_eq!(v.current().unwrap(), "trading");
        v.switch("main");
        assert!(!v.is_unlocked());
        v.unlock("main", PW).unwrap();
        assert_eq!(v.current().unwrap(), "main");
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn export_import_seed_roundtrip() {
        let d = tmpdir("seedrt");
        let mut v = VaultCore::new(d.clone());
        v.create("main", PW).unwrap();
        let seed = v.export_seed("main", PW).unwrap();
        assert_eq!(seed.len(), 64);
        let mut v2 = VaultCore::new(tmpdir("seedrt2"));
        let addr2 = v2.import_seed("restored", &seed, PW).unwrap();
        assert_eq!(addr2, v.address().unwrap());
        let _ = std::fs::remove_dir_all(&d);
        let _ = std::fs::remove_dir_all(v2.dir.clone());
    }

    #[test]
    fn export_seed_wrong_password() {
        let d = tmpdir("seedpw");
        let mut v = VaultCore::new(d.clone());
        v.create("main", PW).unwrap();
        assert!(v.export_seed("main", "wrong password").is_err());
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn change_password_works() {
        let d = tmpdir("chpw");
        let mut v = VaultCore::new(d.clone());
        v.create("main", PW).unwrap();
        v.change_password("main", PW, "brand new password").unwrap();
        assert!(v.unlock("main", PW).is_err());
        assert!(v.unlock("main", "brand new password").is_ok());
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn wrong_password_rejected() {
        let d = tmpdir("wrongpw");
        let mut v = VaultCore::new(d.clone());
        v.create("main", PW).unwrap();
        v.lock();
        assert!(v.unlock("main", "wrong password").is_err());
        assert!(!v.is_unlocked());
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn double_create_rejected() {
        let d = tmpdir("double");
        let mut v = VaultCore::new(d.clone());
        v.create("main", PW).unwrap();
        assert!(v.create("main", PW).is_err());
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn sign_while_locked_rejected() {
        let d = tmpdir("locked");
        let mut v = VaultCore::new(d.clone());
        v.create("main", PW).unwrap();
        v.lock();
        assert!(v.sign(&"ab".repeat(32), 1, "", 1_800_000_000).is_err());
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn tampered_envelope_invalid() {
        let d = tmpdir("tamper");
        let mut v = VaultCore::new(d.clone());
        v.create("main", PW).unwrap();
        let env = v.sign(&"ab".repeat(32), 500, "", 1_800_000_000).unwrap();
        let bad = env.replace("\"amount\":\"500\"", "\"amount\":\"900\"");
        assert_eq!(VaultCore::verify(&bad).unwrap(), "INVALID");
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn short_password_and_bad_name_rejected() {
        let d = tmpdir("reject");
        let mut v = VaultCore::new(d.clone());
        assert!(v.create("main", "short").is_err());
        assert!(v.create("bad name!", PW).is_err());
        assert!(!v.has_wallet());
        let _ = std::fs::remove_dir_all(&d);
    }
}
