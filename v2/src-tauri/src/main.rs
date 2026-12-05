#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde_json::Value;
use std::process::Command;

fn run_powershell_json(script: &str) -> Result<Value, String> {
    let output = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .output()
        .map_err(|error| format!("Could not start PowerShell: {error}"))?;

    if !output.status.success() {
        let detail = String::from_utf8_lossy(&output.stderr);
        return Err(format!("Windows inventory command failed: {}", detail.trim()));
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    serde_json::from_str(stdout.trim())
        .map_err(|error| format!("Could not parse Windows inventory: {error}"))
}

#[tauri::command]
fn get_system_snapshot() -> Result<Value, String> {
    let script = r#"
$ErrorActionPreference = 'Stop'
$os = Get-CimInstance Win32_OperatingSystem
$cpu = (Get-CimInstance Win32_Processor | Select-Object -First 1 -ExpandProperty Name)
$gpu = @(Get-CimInstance Win32_VideoController | ForEach-Object { $_.Name })
$drives = @(Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" | ForEach-Object {
  [pscustomobject]@{
    name = $_.DeviceID
    totalBytes = [double]$_.Size
    freeBytes = [double]$_.FreeSpace
  }
})
[pscustomobject]@{
  computer = $env:COMPUTERNAME
  os = $os.Caption
  version = $os.Version
  build = $os.BuildNumber
  cpu = $cpu
  gpu = $gpu
  ramTotalBytes = ([double]$os.TotalVisibleMemorySize * 1024)
  ramFreeBytes = ([double]$os.FreePhysicalMemory * 1024)
  drives = $drives
} | ConvertTo-Json -Depth 4 -Compress
"#;
    run_powershell_json(script)
}

#[tauri::command]
fn get_startup_items() -> Result<Value, String> {
    let script = r#"
$ErrorActionPreference = 'Stop'
$items = @(Get-CimInstance Win32_StartupCommand | Select-Object Name, Command, Location, User)
ConvertTo-Json -InputObject $items -Depth 4 -Compress
"#;
    run_powershell_json(script)
}

#[tauri::command]
fn get_app_version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_system_snapshot,
            get_startup_items,
            get_app_version
        ])
        .run(tauri::generate_context!())
        .expect("error while running WinGlass");
}