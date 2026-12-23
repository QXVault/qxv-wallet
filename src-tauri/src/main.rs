#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod wallet;

use std::sync::Mutex;
use tauri::{Manager, State};
use wallet::{VaultCore, WalletInfo};

struct AppState(Mutex<VaultCore>);

#[tauri::command]
fn list_wallets(state: State<'_, AppState>) -> Vec<WalletInfo> {
    state.0.lock().unwrap().list_wallets()
}
#[tauri::command]
fn has_wallet(state: State<'_, AppState>) -> bool {
    state.0.lock().unwrap().has_wallet()
}
#[tauri::command]
fn is_unlocked(state: State<'_, AppState>) -> bool {
    state.0.lock().unwrap().is_unlocked()
}
#[tauri::command]
fn current_wallet(state: State<'_, AppState>) -> Option<String> {
    state.0.lock().unwrap().current()
}
#[tauri::command]
fn get_address(state: State<'_, AppState>) -> Option<String> {
    state.0.lock().unwrap().address()
}
#[tauri::command]
fn create_wallet(
    name: String,
    password: String,
    state: State<'_, AppState>,
) -> Result<String, String> {
    state.0.lock().unwrap().create(&name, &password)
}
#[tauri::command]
fn unlock_wallet(
    name: String,
    password: String,
    state: State<'_, AppState>,
) -> Result<String, String> {
    state.0.lock().unwrap().unlock(&name, &password)
}
#[tauri::command]
fn lock_wallet(state: State<'_, AppState>) {
    state.0.lock().unwrap().lock();
}
#[tauri::command]
fn export_seed(
    name: String,
    password: String,
    state: State<'_, AppState>,
) -> Result<String, String> {
    state.0.lock().unwrap().export_seed(&name, &password)
}
#[tauri::command]
fn import_seed(
    name: String,
    seed: String,
    password: String,
    state: State<'_, AppState>,
) -> Result<String, String> {
    state.0.lock().unwrap().import_seed(&name, &seed, &password)
}
#[tauri::command]
fn change_password(
    name: String,
    old_password: String,
    new_password: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state
        .0
        .lock()
        .unwrap()
        .change_password(&name, &old_password, &new_password)
}
#[tauri::command]
fn export_keystore_file(name: String, state: State<'_, AppState>) -> Result<Vec<u8>, String> {
    state.0.lock().unwrap().keystore_bytes(&name)
}
#[tauri::command]
fn sign_tx(
    to: String,
    amount: String,
    body: String,
    state: State<'_, AppState>,
) -> Result<String, String> {
    let amount: u128 = amount.parse().map_err(|_| "bad amount".to_string())?;
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_err(|e| e.to_string())?
        .as_secs();
    state.0.lock().unwrap().sign(&to, amount, &body, now)
}
#[tauri::command]
fn verify_tx(envelope: String) -> Result<String, String> {
    VaultCore::verify(&envelope)
}


#[tauri::command]
fn export_mnemonic(name: String, password: String, state: State<'_, AppState>) -> Result<String, String> {
    state.0.lock().unwrap().export_mnemonic(&name, &password)
}

#[tauri::command]
fn import_mnemonic(name: String, mnemonic: String, password: String, state: State<'_, AppState>) -> Result<String, String> {
    state.0.lock().unwrap().import_mnemonic(&name, &mnemonic, &password)
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
            app.manage(AppState(Mutex::new(VaultCore::new(dir))));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_wallets,
            has_wallet,
            is_unlocked,
            current_wallet,
            get_address,
            create_wallet,
            unlock_wallet,
            lock_wallet,
            export_seed,
              export_mnemonic,
            import_seed,
              import_mnemonic,
            change_password,
            export_keystore_file,
            sign_tx,
            verify_tx
        ])
        .run(tauri::generate_context!())
        .expect("error while running QXV Vault");
}
