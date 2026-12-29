#![windows_subsystem = "windows"]

use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

const APP_EXE: &[u8] = include_bytes!("../../target/release/poke-sigma-dual.exe");
const WEBVIEW_DLL: &[u8] = include_bytes!("../../target/release/WebView2Loader.dll");
const APP_VERSION: &str = "v1.2.1";

fn runtime_dir() -> PathBuf {
    let base = env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(env::temp_dir);
    base.join("PokeSigmaDual").join("runtime").join(APP_VERSION)
}

fn ensure_extracted(path: &Path, bytes: &[u8]) {
    let needs_write = match fs::metadata(path) {
        Ok(meta) => meta.len() != bytes.len() as u64,
        Err(_) => true,
    };
    if needs_write {
        let _ = fs::write(path, bytes);
    }
}

fn main() {
    let dir = runtime_dir();
    let _ = fs::create_dir_all(&dir);

    let exe_path = dir.join("poke-sigma-dual.exe");
    let dll_path = dir.join("WebView2Loader.dll");

    ensure_extracted(&dll_path, WEBVIEW_DLL);
    ensure_extracted(&exe_path, APP_EXE);

    let _ = Command::new(&exe_path).current_dir(&dir).spawn();
}
