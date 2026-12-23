//! VaultCore — wallet logic, testable without WebView.
//! Keys live only in this Rust process; the UI sees addresses and envelopes.

use qxv_keystore::{decrypt_seed, encrypt_seed};
use qxv_pqc::{hybrid_verify, random_seed, vk_hash, HybridKeyPair, HybridSignature, TxPayload};
use std::path::PathBuf;

pub struct VaultCore {
    dir: PathBuf,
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

impl VaultCore {
    pub fn new(dir: PathBuf) -> Self {
        Self {
            dir,
            key: None,
            nonce: 0,
        }
    }

    fn wallet_path(&self) -> PathBuf {
        self.dir.join("wallet.qxv")
    }

    fn address_path(&self) -> PathBuf {
        self.dir.join("address.txt")
    }

    pub fn has_wallet(&self) -> bool {
        self.wallet_path().exists()
    }

    pub fn is_unlocked(&self) -> bool {
        self.key.is_some()
    }

    pub fn address(&self) -> Option<String> {
        std::fs::read_to_string(self.address_path())
            .ok()
            .map(|s| s.trim().to_string())
    }

    pub fn create(&mut self, password: &str) -> Result<String, String> {
        if self.has_wallet() {
            return Err("wallet already exists".to_string());
        }
        if password.len() < 8 {
            return Err("password must be at least 8 characters".to_string());
        }
        std::fs::create_dir_all(&self.dir).map_err(|e| e.to_string())?;
        let seed = random_seed();
        let kp = HybridKeyPair::from_seed(&seed);
        let addr = hex_encode(&vk_hash(&kp.pq_verifying_key_bytes()));
        let blob = encrypt_seed(&seed, password);
        std::fs::write(self.wallet_path(), blob).map_err(|e| e.to_string())?;
        std::fs::write(self.address_path(), &addr).map_err(|e| e.to_string())?;
        self.key = Some(kp);
        self.nonce = 0;
        Ok(addr)
    }

    pub fn unlock(&mut self, password: &str) -> Result<String, String> {
        let blob = std::fs::read(self.wallet_path()).map_err(|_| "no wallet found".to_string())?;
        let seed = decrypt_seed(&blob, password)
            .map_err(|_| "wrong password or corrupted wallet".to_string())?;
        let kp = HybridKeyPair::from_seed(&seed);
        let addr = hex_encode(&vk_hash(&kp.pq_verifying_key_bytes()));
        self.key = Some(kp);
        self.nonce = 0;
        Ok(addr)
    }

    pub fn lock(&mut self) {
        self.key = None;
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
        let addr = v.create(PW).unwrap();
        assert_eq!(addr.len(), 64);
        assert!(v.is_unlocked());
        v.lock();
        assert!(!v.is_unlocked());
        assert_eq!(v.unlock(PW).unwrap(), addr);
        let env = v
            .sign(&"ab".repeat(32), 500, "memo", 1_800_000_000)
            .unwrap();
        assert_eq!(VaultCore::verify(&env).unwrap(), "VALID");
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn wrong_password_rejected() {
        let d = tmpdir("wrongpw");
        let mut v = VaultCore::new(d.clone());
        v.create(PW).unwrap();
        v.lock();
        assert!(v.unlock("wrong password").is_err());
        assert!(!v.is_unlocked());
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn double_create_rejected() {
        let d = tmpdir("double");
        let mut v = VaultCore::new(d.clone());
        v.create(PW).unwrap();
        assert!(v.create(PW).is_err());
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn sign_while_locked_rejected() {
        let d = tmpdir("locked");
        let mut v = VaultCore::new(d.clone());
        v.create(PW).unwrap();
        v.lock();
        assert!(v.sign(&"ab".repeat(32), 1, "", 1_800_000_000).is_err());
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn tampered_envelope_invalid() {
        let d = tmpdir("tamper");
        let mut v = VaultCore::new(d.clone());
        v.create(PW).unwrap();
        let env = v.sign(&"ab".repeat(32), 500, "", 1_800_000_000).unwrap();
        let bad = env.replace("\"amount\":\"500\"", "\"amount\":\"900\"");
        assert_eq!(VaultCore::verify(&bad).unwrap(), "INVALID");
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn short_password_rejected() {
        let d = tmpdir("shortpw");
        let mut v = VaultCore::new(d.clone());
        assert!(v.create("short").is_err());
        assert!(!v.has_wallet());
        let _ = std::fs::remove_dir_all(&d);
    }
}
