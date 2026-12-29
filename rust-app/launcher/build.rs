use std::env;
use std::path::PathBuf;
use std::process::Command;

fn find_windres() -> PathBuf {
    if let Ok(output) = Command::new("where").arg("windres.exe").output() {
        if output.status.success() {
            let stdout = String::from_utf8_lossy(&output.stdout);
            if let Some(first) = stdout.lines().next() {
                let p = PathBuf::from(first.trim());
                if p.exists() {
                    return p;
                }
            }
        }
    }

    if let Ok(local_app) = env::var("LOCALAPPDATA") {
        let pkg_dir = PathBuf::from(local_app)
            .join("Microsoft")
            .join("WinGet")
            .join("Packages");
        if let Ok(entries) = std::fs::read_dir(pkg_dir) {
            for entry in entries.flatten() {
                let candidate = entry
                    .path()
                    .join("mingw64")
                    .join("bin")
                    .join("windres.exe");
                if candidate.exists() {
                    return candidate;
                }
            }
        }
    }

    PathBuf::from("windres")
}

fn main() {
    println!("cargo:rerun-if-changed=../assets/icon.ico");
    println!("cargo:rerun-if-changed=../assets/app.rc");

    let target_os = env::var("CARGO_CFG_TARGET_OS").unwrap_or_default();
    if target_os != "windows" {
        return;
    }

    let manifest_dir = PathBuf::from(env::var("CARGO_MANIFEST_DIR").unwrap());
    let assets_dir = manifest_dir.join("..").join("assets");
    let out_dir = PathBuf::from(env::var("OUT_DIR").unwrap());
    let res_obj = out_dir.join("launcher_icon.o");

    let windres = find_windres();
    let status = Command::new(&windres)
        .current_dir(&assets_dir)
        .arg("--use-temp-file")
        .arg("-i")
        .arg("app.rc")
        .arg("-O")
        .arg("coff")
        .arg("-o")
        .arg(&res_obj)
        .status()
        .expect("Falha ao executar windres no launcher");

    assert!(status.success(), "windres falhou ao compilar app.rc no launcher");
    println!("cargo:rustc-link-arg={}", res_obj.display());
}
