#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod wallet;

use std::sync::Mutex;
use tauri::{Manager, State};
use wallet::VaultCore;

struct AppState(Mutex<VaultCore>);

#[tauri::command]
fn has_wallet(state: State<'_, AppState>) -> bool {
    state.0.lock().unwrap().has_wallet()
}

#[tauri::command]
fn is_unlocked(state: State<'_, AppState>) -> bool {
    state.0.lock().unwrap().is_unlocked()
}

#[tauri::command]
fn get_address(state: State<'_, AppState>) -> Option<String> {
    state.0.lock().unwrap().address()
}

#[tauri::command]
fn create_wallet(password: String, state: State<'_, AppState>) -> Result<String, String> {
    state.0.lock().unwrap().create(&password)
}

#[tauri::command]
fn unlock_wallet(password: String, state: State<'_, AppState>) -> Result<String, String> {
    state.0.lock().unwrap().unlock(&password)
}

#[tauri::command]
fn lock_wallet(state: State<'_, AppState>) {
    state.0.lock().unwrap().lock();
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

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
            app.manage(AppState(Mutex::new(VaultCore::new(dir))));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            has_wallet,
            is_unlocked,
            get_address,
            create_wallet,
            unlock_wallet,
            lock_wallet,
            sign_tx,
            verify_tx
        ])
        .run(tauri::generate_context!())
        .expect("error while running QXV Vault");
}
