#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde_json::{json, Value};
use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

fn hidden_command(program: &str) -> Command {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x08000000;
    let mut command = Command::new(program);
    command.creation_flags(CREATE_NO_WINDOW);
    command
}
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const MAX_SCAN_DEPTH: usize = 6;
const MAX_SCANNED_FILES: usize = 30_000;
const MIN_TEMP_FILE_AGE: Duration = Duration::from_secs(60 * 60);

fn run_powershell(script: &str) -> Result<String, String> {
    let safe_script = format!("$ErrorActionPreference = 'Stop'; {}", script);
    let output = hidden_command("powershell.exe")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            &safe_script,
        ])
        .output()
        .map_err(|error| format!("Could not start PowerShell: {error}"))?;

    if !output.status.success() {
        let detail = String::from_utf8_lossy(&output.stderr);
        return Err(format!("Windows command failed: {}", detail.trim()));
    }

    Ok(String::from_utf8_lossy(&output.stdout).trim().trim_start_matches('\u{feff}').to_string())
}

fn run_powershell_json(script: &str) -> Result<Value, String> {
    let full_script = format!(
        "$ErrorActionPreference = 'Stop'; [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false; {}",
        script
    );
    let stdout = run_powershell(&full_script)?;
    serde_json::from_str(stdout.trim())
        .map_err(|error| format!("Could not parse Windows response: {error}; output: {}", stdout.chars().take(400).collect::<String>()))
}

fn safe_ps_single_quoted(value: &str) -> String {
    value.replace('\'', "''")
}

fn is_smoke_test_mode() -> bool {
    env::args().any(|arg| arg == "--winglass-smoke-test")
}

#[tauri::command]
fn is_smoke_test() -> bool {
    is_smoke_test_mode()
}

#[tauri::command]
fn get_system_snapshot() -> Result<Value, String> {
    let script = r#"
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
    let snapshot = run_powershell_json(script)?;
    if is_smoke_test_mode() {
        let marker = env::temp_dir().join(format!("WinGlass-smoke-{}.json", std::process::id()));
        fs::write(&marker, snapshot.to_string())
            .map_err(|error| format!("System information was read, but the smoke-test marker failed: {error}"))?;
    }
    Ok(snapshot)
}

#[tauri::command]
fn get_startup_items() -> Result<Value, String> {
    let script = r#"
$ErrorActionPreference = 'Stop'
$runPath = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$active = @()
if (Test-Path $runPath) {
    $key = Get-Item -Path $runPath
    foreach ($entryName in $key.GetValueNames()) {
        $kind = $key.GetValueKind($entryName).ToString()
        $value = $key.GetValue($entryName, $null, [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
        $active += [pscustomobject]@{
            Id = [string]$entryName
            Name = [string]$entryName
            Command = [string]$value
            Location = 'HKCU Run'
            User = $env:USERNAME
            Manageable = ($kind -in @('String', 'ExpandString'))
            Kind = $kind
        }
    }
}
$other = @(Get-CimInstance Win32_StartupCommand |
    Where-Object { $_.Location -notmatch 'CurrentVersion\\Run' } |
    Select-Object @{n='Id';e={ 'readonly:' + $_.Name + ':' + $_.Location }},
                  Name, Command, Location, User,
                  @{n='Manageable';e={ $false }},
                  @{n='Kind';e={ 'read-only' }})
$active += $other
$backupFile = Join-Path $env:LOCALAPPDATA 'WinGlass\Backups\startup-items.json'
$disabled = @()
if (Test-Path $backupFile) {
    $saved = Get-Content -Path $backupFile -Raw | ConvertFrom-Json
    $disabled = @($saved)
}
[pscustomobject]@{
    active = @($active)
    disabled = @($disabled)
} | ConvertTo-Json -Depth 5 -Compress
"#;
    run_powershell_json(script)
}

#[tauri::command]
fn disable_startup_item(name: String, confirmed: bool) -> Result<Value, String> {
    if !confirmed {
        return Err("Disabling the startup item was not confirmed.".to_string());
    }
    if name.is_empty() || name.len() > 255 || name.chars().any(|c| c.is_control()) {
        return Err("The startup entry name is invalid.".to_string());
    }
    let safe_name = safe_ps_single_quoted(&name);
    let script = r#"
$ErrorActionPreference = 'Stop'
$runPath = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
if (-not (Test-Path $runPath)) { throw 'The current-user Run key is unavailable.' }
$key = Get-Item -Path $runPath
if ($key.GetValueNames() -notcontains '__NAME__') { throw 'This startup entry has changed or is no longer available. Refresh the list.' }
$kind = $key.GetValueKind('__NAME__').ToString()
if ($kind -notin @('String', 'ExpandString')) { throw 'This startup value type is not supported for reversible editing.' }
$value = $key.GetValue('__NAME__', $null, [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
$backupDirectory = Join-Path $env:LOCALAPPDATA 'WinGlass\Backups'
$backupFile = Join-Path $backupDirectory 'startup-items.json'
New-Item -ItemType Directory -Path $backupDirectory -Force | Out-Null
$records = @()
if (Test-Path $backupFile) { $records = @(Get-Content -Path $backupFile -Raw | ConvertFrom-Json) }
if (@($records | Where-Object { $_.name -eq '__NAME__' }).Count -gt 0) { throw 'A backup for this startup item already exists.' }
$records += [pscustomobject]@{ name = '__NAME__'; value = [string]$value; kind = $kind; savedAt = (Get-Date).ToString('o') }
$records | ConvertTo-Json -Depth 4 -Compress | Set-Content -Path $backupFile -Encoding UTF8
Remove-ItemProperty -Path $runPath -Name '__NAME__' -ErrorAction Stop
[pscustomobject]@{ success = $true; name = '__NAME__'; message = 'Startup entry disabled. Its original value is saved for restore.' } | ConvertTo-Json -Compress
"#.replace("__NAME__", &safe_name);
    run_powershell_json(&script)
}

#[tauri::command]
fn restore_startup_item(name: String, confirmed: bool) -> Result<Value, String> {
    if !confirmed {
        return Err("Restoring the startup item was not confirmed.".to_string());
    }
    if name.is_empty() || name.len() > 255 || name.chars().any(|c| c.is_control()) {
        return Err("The startup entry name is invalid.".to_string());
    }
    let safe_name = safe_ps_single_quoted(&name);
    let script = r#"
$ErrorActionPreference = 'Stop'
$runPath = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$backupFile = Join-Path $env:LOCALAPPDATA 'WinGlass\Backups\startup-items.json'
if (-not (Test-Path $backupFile)) { throw 'No saved startup backup was found.' }
$records = @(Get-Content -Path $backupFile -Raw | ConvertFrom-Json)
$entry = $records | Where-Object { $_.name -eq '__NAME__' } | Select-Object -First 1
if ($null -eq $entry) { throw 'The saved startup item was not found.' }
New-Item -Path $runPath -Force | Out-Null
if ((Get-Item -Path $runPath).GetValueNames() -contains '__NAME__') { throw 'A startup entry with this name already exists. It was not overwritten.' }
New-ItemProperty -Path $runPath -Name '__NAME__' -Value ([string]$entry.value) -PropertyType ([string]$entry.kind) -Force | Out-Null
$remaining = @($records | Where-Object { $_.name -ne '__NAME__' })
if ($remaining.Count -gt 0) {
    $remaining | ConvertTo-Json -Depth 4 -Compress | Set-Content -Path $backupFile -Encoding UTF8
} else {
    Remove-Item -Path $backupFile -Force
}
[pscustomobject]@{ success = $true; name = '__NAME__'; message = 'The original startup entry was restored.' } | ConvertTo-Json -Compress
"#.replace("__NAME__", &safe_name);
    run_powershell_json(&script)
}

#[tauri::command]
fn get_defender_status() -> Result<Value, String> {
    let script = r#"
try {
  $s = Get-MpComputerStatus
  [pscustomobject]@{
    available = $true
    antivirusEnabled = [bool]$s.AntivirusEnabled
    realTimeProtection = [bool]$s.RealTimeProtectionEnabled
    behaviorMonitor = [bool]$s.BehaviorMonitorEnabled
    signaturesUpdated = ([int]$s.AntivirusSignatureAge -le 3)
    signatureAgeDays = [int]$s.AntivirusSignatureAge
  } | ConvertTo-Json -Compress
} catch {
  [pscustomobject]@{ available = $false; error = $_.Exception.Message } | ConvertTo-Json -Compress
}
"#;
    run_powershell_json(script)
}

#[tauri::command]
fn get_defender_detections() -> Result<Value, String> {
    let script = r#"
$ErrorActionPreference = 'Stop'
try {
    $items = @(Get-MpThreatDetection -ErrorAction Stop |
        Sort-Object InitialDetectionTime -Descending |
        Select-Object -First 30 ThreatID, InitialDetectionTime, ActionSuccess, Resources, ProcessName, ThreatStatusID)
    ConvertTo-Json -InputObject $items -Depth 5 -Compress
} catch {
    [pscustomobject]@{ available = $false; error = $_.Exception.Message } | ConvertTo-Json -Compress
}
"#;
    run_powershell_json(script)
}

#[tauri::command]
fn run_defender_quick_scan(confirmed: bool) -> Result<Value, String> {
    if !confirmed {
        return Err("The scan was not confirmed by the user.".to_string());
    }
    let script = r#"
if (-not (Get-Command Start-MpScan -ErrorAction SilentlyContinue)) {
  throw "Microsoft Defender scan command is unavailable on this device."
}
Start-MpScan -ScanType QuickScan
"Microsoft Defender quick scan was requested. Check Windows Security for its progress and results."
"#;
    let message = run_powershell(script)?;
    Ok(json!({ "started": true, "message": message }))
}

#[tauri::command]
fn run_defender_custom_scan(path: String, confirmed: bool) -> Result<Value, String> {
    if !confirmed {
        return Err("The scan was not confirmed by the user.".to_string());
    }
    let input = PathBuf::from(&path);
    let canonical = input.canonicalize().map_err(|error| format!("Selected path is unavailable: {error}"))?;
    if !canonical.is_file() && !canonical.is_dir() {
        return Err("Choose an existing file or folder.".to_string());
    }
    let safe_path = safe_ps_single_quoted(&canonical.display().to_string());
    let script = format!(
        "if (-not (Get-Command Start-MpScan -ErrorAction SilentlyContinue)) {{ throw 'Microsoft Defender scan command is unavailable.' }}; Start-MpScan -ScanType CustomScan -ScanPath '{}'; 'Microsoft Defender custom scan was requested.'",
        safe_path
    );
    let message = run_powershell(&script)?;
    Ok(json!({ "started": true, "message": message, "path": canonical.display().to_string() }))
}


#[tauri::command]
fn get_available_driver_updates() -> Result<Value, String> {
    let script = r#"
$ErrorActionPreference = 'Stop'
$session = New-Object -ComObject Microsoft.Update.Session
$searcher = $session.CreateUpdateSearcher()
$result = $searcher.Search("IsInstalled=0 and IsHidden=0 and Type='Driver'")
$updates = @()
for ($i = 0; $i -lt $result.Updates.Count; $i++) {
    $update = $result.Updates.Item($i)
    $categories = @($update.Categories | ForEach-Object { $_.Name })
    $manufacturer = ''; $model = ''; $provider = ''; $driverClass = ''; $driverDate = ''; $hardwareId = ''
    try { $manufacturer = [string]$update.DriverManufacturer } catch {}
    try { $model = [string]$update.DriverModel } catch {}
    try { $provider = [string]$update.DriverProvider } catch {}
    try { $driverClass = [string]$update.DriverClass } catch {}
    try { $driverDate = [string]$update.DriverVerDate } catch {}
    try { $hardwareId = [string]$update.DriverHardwareID } catch {}
    $updates += [pscustomobject]@{
        title = [string]$update.Title
        updateId = [string]$update.Identity.UpdateID
        revision = [int]$update.Identity.RevisionNumber
        description = [string]$update.Description
        manufacturer = $manufacturer
        model = $model
        provider = $provider
        driverClass = $driverClass
        driverDate = $driverDate
        hardwareId = $hardwareId
        categories = $categories
        downloaded = [bool]$update.IsDownloaded
        rebootBehavior = [int]$update.InstallationBehavior.RebootBehavior
        maxDownloadBytes = [double]$update.MaxDownloadSize
    }
}
[pscustomobject]@{
    count = $updates.Count
    updates = $updates
    source = 'Windows Update Agent'
} | ConvertTo-Json -Depth 6 -Compress
"#;
    run_powershell_json(script)
}

#[tauri::command]
fn install_driver_update(update_id: String, revision: i32, confirmed: bool) -> Result<Value, String> {
    if !confirmed {
        return Err("Driver installation was not confirmed.".to_string());
    }
    if update_id.len() != 36
        || !update_id.bytes().all(|c| c.is_ascii_hexdigit() || c == b'-')
        || revision < 0
    {
        return Err("The selected Windows Update identity is invalid.".to_string());
    }

    let safe_id = safe_ps_single_quoted(&update_id);
    let script = format!(r#"
$ErrorActionPreference = 'Stop'
$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {{
    throw 'Administrator rights are required. Close WinGlass and run it as Administrator, then retry.'
}}
$session = New-Object -ComObject Microsoft.Update.Session
$searcher = $session.CreateUpdateSearcher()
$criteria = "IsInstalled=0 and IsHidden=0 and Type='Driver' and UpdateID='{}' and RevisionNumber={}"
$search = $searcher.Search($criteria)
if ($search.Updates.Count -ne 1) {{
    throw 'The selected driver update is no longer available. Check for updates again.'
}}
$update = $search.Updates.Item(0)
if (-not $update.EulaAccepted) {{ $update.AcceptEula() }}
$collection = New-Object -ComObject Microsoft.Update.UpdateColl
[void]$collection.Add($update)
$downloader = $session.CreateUpdateDownloader()
$downloader.Updates = $collection
$download = $downloader.Download()
if ($download.ResultCode -notin 2, 3 -or -not $update.IsDownloaded) {{
    throw "Driver download failed. Windows Update result code: $($download.ResultCode)"
}}
$installer = $session.CreateUpdateInstaller()
$installer.Updates = $collection
$install = $installer.Install()
$perUpdate = $install.GetUpdateResult(0)
[pscustomobject]@{{
    success = ($install.ResultCode -in 2, 3 -and $perUpdate.ResultCode -in 2, 3)
    resultCode = [int]$install.ResultCode
    updateResultCode = [int]$perUpdate.ResultCode
    rebootRequired = [bool]$install.RebootRequired
    title = [string]$update.Title
    message = 'Windows Update Agent completed the selected driver installation attempt.'
}} | ConvertTo-Json -Compress
"#, safe_id, revision);
    run_powershell_json(&script)
}

#[tauri::command]
fn open_official_driver_page(vendor: String) -> Result<Value, String> {
    let url = match vendor.as_str() {
        "amd-rx5700xt" => "https://www.amd.com/en/support/downloads/drivers.html/graphics/radeon-rx/radeon-rx-5000-series/amd-radeon-rx-5700-xt.html",
        "amd" => "https://www.amd.com/en/support/download/drivers.html",
        "nvidia" => "https://www.nvidia.com/en-us/software/nvidia-app/",
        "intel" => "https://www.intel.com/content/www/us/en/support/detect.html",
        _ => return Err("Unsupported driver vendor. Only official vendor destinations are allowed.".to_string()),
    };
    hidden_command("explorer.exe")
        .arg(url)
        .spawn()
        .map_err(|error| format!("Could not open the official driver page: {error}"))?;
    Ok(json!({ "success": true, "vendor": vendor, "url": url }))
}

#[tauri::command]
fn get_driver_inventory() -> Result<Value, String> {
    let script = r#"
$items = @(Get-CimInstance Win32_PnPSignedDriver |
  Sort-Object DeviceName |
  Select-Object -First 150 DeviceName, DriverVersion, Manufacturer, DriverDate, InfName)
ConvertTo-Json -InputObject $items -Depth 4 -Compress
"#;
    run_powershell_json(script)
}

fn parse_winget_upgrade_table(output: &str) -> Vec<Value> {
    let lines: Vec<&str> = output.lines().collect();
    let header_index = match lines.iter().position(|line| {
        let lower = line.to_ascii_lowercase();
        lower.contains("name")
            && lower.contains("id")
            && lower.contains("version")
            && lower.contains("available")
    }) {
        Some(index) => index,
        None => return Vec::new(),
    };
    let header = lines[header_index];
    let id_start = match header.find("Id") {
        Some(index) => index,
        None => return Vec::new(),
    };
    let version_start = match header.find("Version") {
        Some(index) if index > id_start => index,
        _ => return Vec::new(),
    };
    let available_start = match header.find("Available") {
        Some(index) if index > version_start => index,
        _ => return Vec::new(),
    };
    let source_start = header.find("Source").filter(|index| *index > available_start);

    let mut updates = Vec::new();
    for line in lines.iter().skip(header_index + 1) {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.chars().all(|c| c == '-' || c == ' ') {
            continue;
        }
        let slice = |start: usize, end: Option<usize>| -> String {
            let from = start.min(line.len());
            let to = end.unwrap_or(line.len()).min(line.len());
            if from > to { return String::new(); }
            line.get(from..to).unwrap_or("").trim().to_string()
        };
        let name = slice(0, Some(id_start));
        let package_id = slice(id_start, Some(version_start));
        let current_version = slice(version_start, Some(available_start));
        let available_version = slice(available_start, source_start);
        let source = source_start.map(|start| slice(start, None)).unwrap_or_default();

        let valid_id = !package_id.is_empty()
            && package_id.len() <= 180
            && package_id.bytes().all(|c| c.is_ascii_alphanumeric() || b"._-+".contains(&c));
        if valid_id && !name.is_empty() {
            updates.push(json!({
                "name": name,
                "id": package_id,
                "currentVersion": current_version,
                "availableVersion": available_version,
                "source": source
            }));
        }
    }
    updates
}

#[tauri::command]
fn get_app_updates() -> Result<Value, String> {
    let output = hidden_command("winget")
        .args([
            "upgrade",
            "--include-unknown",
            "--accept-source-agreements",
        ])
        .output()
        .map_err(|error| format!("WinGet is unavailable. Install or update App Installer: {error}"))?;

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).to_string();
    let combined = format!("{}{}", stdout, stderr);
    let updates = parse_winget_upgrade_table(&combined);
    Ok(json!({
        "available": true,
        "success": output.status.success(),
        "exitCode": output.status.code(),
        "updates": updates,
        "count": updates.len(),
        "output": combined
    }))
}

#[tauri::command]
fn upgrade_app(package_id: String, confirmed: bool) -> Result<Value, String> {
    if !confirmed {
        return Err("The application update was not confirmed.".to_string());
    }
    if package_id.is_empty()
        || package_id.len() > 120
        || !package_id.bytes().all(|c| c.is_ascii_alphanumeric() || b"._-+".contains(&c))
    {
        return Err("The package identifier contains unsupported characters.".to_string());
    }

    let output = hidden_command("winget")
        .args([
            "upgrade",
            "--id",
            &package_id,
            "--exact",
            "--accept-package-agreements",
            "--accept-source-agreements",
        ])
        .output()
        .map_err(|error| format!("WinGet could not be started: {error}"))?;

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).to_string();
    Ok(json!({
        "success": output.status.success(),
        "exitCode": output.status.code(),
        "output": format!("{}{}", stdout, stderr)
    }))
}

fn cleanup_targets() -> Vec<(String, String, PathBuf)> {
    let mut targets = vec![("user_temp".to_string(), "User temporary files".to_string(), env::temp_dir())];
    if let Some(local) = env::var_os("LOCALAPPDATA") {
        targets.push((
            "crash_dumps".to_string(),
            "User crash dumps".to_string(),
            PathBuf::from(local).join("CrashDumps"),
        ));
    }
    targets
}

#[derive(Default)]
struct FileStats {
    files: usize,
    bytes: u64,
    deleted: usize,
    skipped_recent: usize,
    failed: usize,
}

fn walk_files(root: &Path, depth: usize, stats: &mut FileStats) {
    if depth > MAX_SCAN_DEPTH || stats.files >= MAX_SCANNED_FILES {
        return;
    }
    let entries = match fs::read_dir(root) {
        Ok(entries) => entries,
        Err(_) => return,
    };
    for entry in entries.flatten() {
        if stats.files >= MAX_SCANNED_FILES {
            break;
        }
        let file_type = match entry.file_type() {
            Ok(file_type) => file_type,
            Err(_) => continue,
        };
        if file_type.is_symlink() {
            continue;
        }
        if file_type.is_dir() {
            walk_files(&entry.path(), depth + 1, stats);
        } else if file_type.is_file() {
            if let Ok(metadata) = entry.metadata() {
                stats.files += 1;
                stats.bytes = stats.bytes.saturating_add(metadata.len());
            }
        }
    }
}

fn delete_old_files(root: &Path, canonical_root: &Path, depth: usize, stats: &mut FileStats) {
    if depth > MAX_SCAN_DEPTH || stats.files >= MAX_SCANNED_FILES {
        return;
    }
    let entries = match fs::read_dir(root) {
        Ok(entries) => entries,
        Err(_) => return,
    };
    for entry in entries.flatten() {
        if stats.files >= MAX_SCANNED_FILES {
            break;
        }
        let path = entry.path();
        let file_type = match entry.file_type() {
            Ok(file_type) => file_type,
            Err(_) => continue,
        };
        if file_type.is_symlink() {
            continue;
        }
        if file_type.is_dir() {
            delete_old_files(&path, canonical_root, depth + 1, stats);
            continue;
        }
        if !file_type.is_file() {
            continue;
        }
        let safe_path = match path.canonicalize() {
            Ok(path) => path,
            Err(_) => {
                stats.failed += 1;
                continue;
            }
        };
        if !safe_path.starts_with(canonical_root) {
            stats.failed += 1;
            continue;
        }
        stats.files += 1;
        let metadata = match fs::metadata(&safe_path) {
            Ok(metadata) => metadata,
            Err(_) => {
                stats.failed += 1;
                continue;
            }
        };
        let age = metadata
            .modified()
            .ok()
            .and_then(|modified| SystemTime::now().duration_since(modified).ok())
            .unwrap_or_default();
        if age < MIN_TEMP_FILE_AGE {
            stats.skipped_recent += 1;
            continue;
        }
        match fs::remove_file(&safe_path) {
            Ok(()) => stats.deleted += 1,
            Err(_) => stats.failed += 1,
        }
    }
}

#[tauri::command]
fn get_cleanup_preview() -> Result<Value, String> {
    let mut rows = Vec::new();
    for (id, label, path) in cleanup_targets() {
        let exists = path.is_dir();
        let mut stats = FileStats::default();
        if exists {
            walk_files(&path, 0, &mut stats);
        }
        rows.push(json!({
            "id": id,
            "label": label,
            "path": path.display().to_string(),
            "exists": exists,
            "files": stats.files,
            "bytes": stats.bytes,
            "note": "Files newer than one hour will be skipped."
        }));
    }
    Ok(Value::Array(rows))
}

#[tauri::command]
fn clean_temp_files(target_id: String, confirmed: bool) -> Result<Value, String> {
    if !confirmed {
        return Err("Cleanup was not confirmed.".to_string());
    }
    let (_, label, path) = cleanup_targets()
        .into_iter()
        .find(|(id, _, _)| id == &target_id)
        .ok_or_else(|| "Unknown cleanup target.".to_string())?;

    let root_meta = fs::symlink_metadata(&path)
        .map_err(|error| format!("Cleanup target is unavailable: {error}"))?;
    if !root_meta.is_dir() || root_meta.file_type().is_symlink() {
        return Err("Cleanup target is not a safe local directory.".to_string());
    }
    let canonical_root = path.canonicalize().map_err(|error| error.to_string())?;
    let mut stats = FileStats::default();
    delete_old_files(&canonical_root, &canonical_root, 0, &mut stats);

    Ok(json!({
        "target": label,
        "deletedFiles": stats.deleted,
        "skippedRecentFiles": stats.skipped_recent,
        "failedFiles": stats.failed,
        "message": "Only older files inside the selected built-in temporary folder were considered. Subfolders and links were not removed."
    }))
}

fn classify_upscaler(name: &str) -> Option<&'static str> {
    match name.to_ascii_lowercase().as_str() {
        "nvngx_dlss.dll" | "nvngx_dlssg.dll" | "nvngx_dlssd.dll" | "nvngx_dlss_d.dll" => Some("NVIDIA DLSS"),
        "amd_fidelityfx_dx12.dll" | "ffx_fsr2_api_dx12_x64.dll" | "ffx_fsr3_dx12_x64.dll" | "ffx_fsr3_x64.dll" => Some("AMD FSR"),
        "libxess.dll" | "libxess_fg.dll" | "xess.dll" => Some("Intel XeSS"),
        _ => None,
    }
}

fn inspect_game_files(root: &Path, depth: usize, results: &mut Vec<Value>, visited: &mut usize) {
    if depth > 5 || *visited >= MAX_SCANNED_FILES {
        return;
    }
    let entries = match fs::read_dir(root) {
        Ok(entries) => entries,
        Err(_) => return,
    };
    for entry in entries.flatten() {
        if *visited >= MAX_SCANNED_FILES {
            break;
        }
        let file_type = match entry.file_type() {
            Ok(file_type) => file_type,
            Err(_) => continue,
        };
        if file_type.is_symlink() {
            continue;
        }
        if file_type.is_dir() {
            inspect_game_files(&entry.path(), depth + 1, results, visited);
            continue;
        }
        if !file_type.is_file() {
            continue;
        }
        *visited += 1;
        let name = entry.file_name().to_string_lossy().to_string();
        if let Some(category) = classify_upscaler(&name) {
            if let Ok(metadata) = entry.metadata() {
                results.push(json!({
                    "name": name,
                    "path": entry.path().display().to_string(),
                    "category": category,
                    "sizeBytes": metadata.len(),
                    "modified": metadata.modified().ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map(|d| d.as_secs())
                }));
            }
        }
    }
}

#[tauri::command]
fn inspect_game_folder(path: String) -> Result<Value, String> {
    let selected = PathBuf::from(&path);
    let canonical = selected.canonicalize().map_err(|error| format!("Selected game folder is unavailable: {error}"))?;
    if !canonical.is_dir() {
        return Err("Select a game folder, not a file.".to_string());
    }
    let mut results = Vec::new();
    let mut visited = 0usize;
    inspect_game_files(&canonical, 0, &mut results, &mut visited);
    Ok(json!({
        "folder": canonical.display().to_string(),
        "filesInspected": visited,
        "matches": results,
        "note": "Read-only filename inspection. No game files were changed or replaced."
    }))
}


fn run_powercfg(args: &[&str]) -> Result<String, String> {
    let output = hidden_command("powercfg.exe")
        .args(args)
        .output()
        .map_err(|error| format!("Could not start powercfg.exe: {error}"))?;
    if !output.status.success() {
        return Err(format!(
            "powercfg failed: {}",
            String::from_utf8_lossy(&output.stderr).trim()
        ));
    }
    Ok(String::from_utf8_lossy(&output.stdout).trim().to_string())
}

fn is_guid(value: &str) -> bool {
    value.len() == 36
        && value.bytes().enumerate().all(|(i, c)| {
            if [8, 13, 18, 23].contains(&i) { c == b'-' } else { c.is_ascii_hexdigit() }
        })
}

fn power_plan_backup_path() -> Result<PathBuf, String> {
    let local = env::var_os("LOCALAPPDATA")
        .ok_or_else(|| "LOCALAPPDATA is not available.".to_string())?;
    Ok(PathBuf::from(local).join("WinGlass").join("Backups").join("power-plan.txt"))
}

#[tauri::command]
fn get_power_plan_status() -> Result<Value, String> {
    let active = run_powercfg(&["/getactivescheme"])?;
    let available = run_powercfg(&["/list"])?;
    let active_guid = active
        .split_whitespace()
        .map(|part| part.trim_matches(|c: char| !c.is_ascii_hexdigit() && c != '-'))
        .find(|part| is_guid(part))
        .ok_or_else(|| format!("Could not read the active Windows power scheme: {active}"))?;
    let backup_available = power_plan_backup_path()?.is_file();
    Ok(json!({
        "activeText": active,
        "activeGuid": active_guid,
        "availableText": available,
        "backupAvailable": backup_available
    }))
}

#[tauri::command]
fn set_power_plan(scheme_id: String, confirmed: bool) -> Result<Value, String> {
    if !confirmed {
        return Err("The power plan change was not confirmed.".to_string());
    }
    const ALLOWED: [&str; 3] = [
        "381b4222-f694-41f0-9685-ff5bb260df2e",
        "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c",
        "a1841308-3541-4fab-bc81-f71556f20b4a",
    ];
    let normalized = scheme_id.to_ascii_lowercase();
    if !ALLOWED.contains(&normalized.as_str()) {
        return Err("This Windows power scheme is not supported by WinGlass.".to_string());
    }
    let available = run_powercfg(&["/list"])?;
    if !available.to_ascii_lowercase().contains(&normalized) {
        return Err("This power scheme is not installed on this PC. WinGlass will not create or replace power schemes automatically.".to_string());
    }

    let current = run_powercfg(&["/getactivescheme"])?;
    let current_guid = current
        .split_whitespace()
        .map(|part| part.trim_matches(|c: char| !c.is_ascii_hexdigit() && c != '-'))
        .find(|part| is_guid(part))
        .ok_or_else(|| format!("Could not read the current power scheme: {current}"))?
        .to_string();

    let backup_path = power_plan_backup_path()?;
    if !backup_path.is_file() {
        let parent = backup_path.parent().ok_or_else(|| "Backup path is invalid.".to_string())?;
        fs::create_dir_all(parent).map_err(|error| format!("Could not create power plan backup folder: {error}"))?;
        fs::write(&backup_path, &current_guid).map_err(|error| format!("Could not save the previous power plan: {error}"))?;
    }
    run_powercfg(&["/setactive", &normalized])?;
    let updated = run_powercfg(&["/getactivescheme"])?;
    Ok(json!({
        "success": true,
        "message": updated,
        "previousSaved": current_guid
    }))
}

#[tauri::command]
fn restore_power_plan(confirmed: bool) -> Result<Value, String> {
    if !confirmed {
        return Err("Restoring the previous power plan was not confirmed.".to_string());
    }
    let backup_path = power_plan_backup_path()?;
    let saved = fs::read_to_string(&backup_path)
        .map_err(|error| format!("No saved power plan is available: {error}"))?;
    let guid = saved.trim().to_ascii_lowercase();
    if !is_guid(&guid) {
        return Err("The saved power plan identity is invalid. No settings were changed.".to_string());
    }
    let available = run_powercfg(&["/list"])?;
    if !available.to_ascii_lowercase().contains(&guid) {
        return Err("The previously active power plan is no longer installed. The backup was kept.".to_string());
    }
    run_powercfg(&["/setactive", &guid])?;
    fs::remove_file(&backup_path).map_err(|error| format!("Power plan was restored, but the backup could not be removed: {error}"))?;
    let updated = run_powercfg(&["/getactivescheme"])?;
    Ok(json!({ "success": true, "message": updated }))
}

#[tauri::command]
fn get_game_mode_status() -> Result<Value, String> {
    let script = r#"
$registryPath = 'HKCU:\Software\Microsoft\GameBar'
$value = $null
$present = $false
try {
  $value = Get-ItemPropertyValue -Path $registryPath -Name 'AutoGameModeEnabled' -ErrorAction Stop
  $present = $true
} catch {}
$backup = Join-Path $env:LOCALAPPDATA 'WinGlass\Backups\game-mode.json'
[pscustomobject]@{
  enabled = ($present -and [int]$value -eq 1)
  configured = $present
  value = $value
  backupAvailable = (Test-Path $backup)
} | ConvertTo-Json -Compress
"#;
    run_powershell_json(script)
}

#[tauri::command]
fn enable_game_mode(confirmed: bool) -> Result<Value, String> {
    if !confirmed {
        return Err("The Game Mode change was not confirmed.".to_string());
    }
    let script = r#"
$ErrorActionPreference = 'Stop'
$registryPath = 'HKCU:\Software\Microsoft\GameBar'
$backupDirectory = Join-Path $env:LOCALAPPDATA 'WinGlass\Backups'
$backup = Join-Path $backupDirectory 'game-mode.json'
New-Item -ItemType Directory -Path $backupDirectory -Force | Out-Null
if (-not (Test-Path $backup)) {
  $oldValue = $null
  $present = $false
  try {
    $oldValue = Get-ItemPropertyValue -Path $registryPath -Name 'AutoGameModeEnabled' -ErrorAction Stop
    $present = $true
  } catch {}
  [pscustomobject]@{ present = $present; value = $oldValue } |
    ConvertTo-Json -Compress | Set-Content -Path $backup -Encoding UTF8
}
New-Item -Path $registryPath -Force | Out-Null
New-ItemProperty -Path $registryPath -Name 'AutoGameModeEnabled' -PropertyType DWord -Value 1 -Force | Out-Null
'Game Mode has been enabled for the current Windows user. The previous registry value is saved for undo.'
"#;
    let message = run_powershell(script)?;
    Ok(json!({ "success": true, "message": message }))
}

#[tauri::command]
fn restore_game_mode(confirmed: bool) -> Result<Value, String> {
    if !confirmed {
        return Err("Restoring the Game Mode setting was not confirmed.".to_string());
    }
    let script = r#"
$ErrorActionPreference = 'Stop'
$registryPath = 'HKCU:\Software\Microsoft\GameBar'
$backup = Join-Path $env:LOCALAPPDATA 'WinGlass\Backups\game-mode.json'
if (-not (Test-Path $backup)) { throw 'No saved Game Mode backup was found.' }
$data = Get-Content -Path $backup -Raw | ConvertFrom-Json
if ($data.present) {
  New-Item -Path $registryPath -Force | Out-Null
  New-ItemProperty -Path $registryPath -Name 'AutoGameModeEnabled' -PropertyType DWord -Value ([int]$data.value) -Force | Out-Null
} else {
  Remove-ItemProperty -Path $registryPath -Name 'AutoGameModeEnabled' -ErrorAction SilentlyContinue
}
Remove-Item -Path $backup -Force
'The original Game Mode registry value has been restored.'
"#;
    let message = run_powershell(script)?;
    Ok(json!({ "success": true, "message": message }))
}

#[tauri::command]
fn get_windows_appearance_status() -> Result<Value, String> {
    let script = r#"
$registryPath = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize'
function Read-Dword($name) {
  try { return Get-ItemPropertyValue -Path $registryPath -Name $name -ErrorAction Stop } catch { return $null }
}
$apps = Read-Dword 'AppsUseLightTheme'
$system = Read-Dword 'SystemUsesLightTheme'
$transparency = Read-Dword 'EnableTransparency'
$darkMode = $null
if ($null -ne $apps -and $null -ne $system) { $darkMode = ([int]$apps -eq 0 -and [int]$system -eq 0) }
$transparencyEnabled = $null
if ($null -ne $transparency) { $transparencyEnabled = ([int]$transparency -eq 1) }
$backup = Join-Path $env:LOCALAPPDATA 'WinGlass\Backups\windows-appearance.json'
[pscustomobject]@{
  darkMode = $darkMode
  transparency = $transparencyEnabled
  backupAvailable = (Test-Path $backup)
} | ConvertTo-Json -Compress
"#;
    run_powershell_json(script)
}

#[tauri::command]
fn apply_windows_appearance(dark_mode: bool, transparency: bool, confirmed: bool) -> Result<Value, String> {
    if !confirmed {
        return Err("The Windows appearance change was not confirmed.".to_string());
    }
    let dark_value = if dark_mode { "0" } else { "1" };
    let transparency_value = if transparency { "1" } else { "0" };
    let script = r#"
$ErrorActionPreference = 'Stop'
$registryPath = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize'
$backupDirectory = Join-Path $env:LOCALAPPDATA 'WinGlass\Backups'
$backup = Join-Path $backupDirectory 'windows-appearance.json'
New-Item -ItemType Directory -Path $backupDirectory -Force | Out-Null
if (-not (Test-Path $backup)) {
  function Save-Dword($name) {
    $oldValue = $null
    $present = $false
    try {
      $oldValue = Get-ItemPropertyValue -Path $registryPath -Name $name -ErrorAction Stop
      $present = $true
    } catch {}
    return @{ present = $present; value = $oldValue }
  }
  $saved = [pscustomobject]@{
    appsUseLightTheme = (Save-Dword 'AppsUseLightTheme')
    systemUsesLightTheme = (Save-Dword 'SystemUsesLightTheme')
    enableTransparency = (Save-Dword 'EnableTransparency')
  }
  $saved | ConvertTo-Json -Depth 4 -Compress | Set-Content -Path $backup -Encoding UTF8
}
New-Item -Path $registryPath -Force | Out-Null
New-ItemProperty -Path $registryPath -Name 'AppsUseLightTheme' -PropertyType DWord -Value __DARK__ -Force | Out-Null
New-ItemProperty -Path $registryPath -Name 'SystemUsesLightTheme' -PropertyType DWord -Value __DARK__ -Force | Out-Null
New-ItemProperty -Path $registryPath -Name 'EnableTransparency' -PropertyType DWord -Value __TRANSPARENCY__ -Force | Out-Null
'Windows appearance settings were applied for the current user. The previous values are saved for undo.'
"#.replace("__DARK__", dark_value).replace("__TRANSPARENCY__", transparency_value);
    let message = run_powershell(&script)?;
    Ok(json!({ "success": true, "message": message }))
}

#[tauri::command]
fn restore_windows_appearance(confirmed: bool) -> Result<Value, String> {
    if !confirmed {
        return Err("Restoring Windows appearance was not confirmed.".to_string());
    }
    let script = r#"
$ErrorActionPreference = 'Stop'
$registryPath = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize'
$backup = Join-Path $env:LOCALAPPDATA 'WinGlass\Backups\windows-appearance.json'
if (-not (Test-Path $backup)) { throw 'No saved Windows appearance backup was found.' }
$data = Get-Content -Path $backup -Raw | ConvertFrom-Json
function Restore-Dword($name, $entry) {
  if ($entry.present) {
    New-ItemProperty -Path $registryPath -Name $name -PropertyType DWord -Value ([int]$entry.value) -Force | Out-Null
  } else {
    Remove-ItemProperty -Path $registryPath -Name $name -ErrorAction SilentlyContinue
  }
}
Restore-Dword 'AppsUseLightTheme' $data.appsUseLightTheme
Restore-Dword 'SystemUsesLightTheme' $data.systemUsesLightTheme
Restore-Dword 'EnableTransparency' $data.enableTransparency
Remove-Item -Path $backup -Force
'Previous Windows appearance settings have been restored.'
"#;
    let message = run_powershell(&script)?;
    Ok(json!({ "success": true, "message": message }))
}

#[tauri::command]
fn get_app_version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            get_system_snapshot,
            is_smoke_test,
            get_startup_items,
            disable_startup_item,
            restore_startup_item,
            get_defender_status,
            get_defender_detections,
            run_defender_quick_scan,
            run_defender_custom_scan,
            get_driver_inventory,
            get_available_driver_updates,
            open_official_driver_page,
            install_driver_update,
            get_app_updates,
            upgrade_app,
            get_cleanup_preview,
            clean_temp_files,
            inspect_game_folder,
            get_game_mode_status,
            get_power_plan_status,
            set_power_plan,
            restore_power_plan,
            enable_game_mode,
            restore_game_mode,
            get_windows_appearance_status,
            apply_windows_appearance,
            restore_windows_appearance,
            get_app_version
        ])
        .run(tauri::generate_context!())
        .expect("error while running WinGlass");
}


#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_a_single_winget_upgrade_row() {
        let header = format!(
            "{:<24}{:<22}{:<14}{:<14}{}",
            "Name", "Id", "Version", "Available", "Source"
        );
        let row = format!(
            "{:<24}{:<22}{:<14}{:<14}{}",
            "7-Zip 24.09 (x64)", "7zip.7zip", "24.09", "25.00", "winget"
        );
        let sample = format!("{}\n{}\n{}\n", header, "-".repeat(header.len()), row);
        let updates = parse_winget_upgrade_table(&sample);

        assert_eq!(updates.len(), 1);
        assert_eq!(updates[0]["name"], "7-Zip 24.09 (x64)");
        assert_eq!(updates[0]["id"], "7zip.7zip");
        assert_eq!(updates[0]["currentVersion"], "24.09");
        assert_eq!(updates[0]["availableVersion"], "25.00");
        assert_eq!(updates[0]["source"], "winget");
    }

    #[test]
    fn ignores_winget_rows_with_invalid_package_identifiers() {
        let header = format!(
            "{:<24}{:<22}{:<14}{:<14}{}",
            "Name", "Id", "Version", "Available", "Source"
        );
        let row = format!(
            "{:<24}{:<22}{:<14}{:<14}{}",
            "Example App", "invalid package id!", "1.0", "2.0", "winget"
        );
        let sample = format!("{}\n{}\n{}\n", header, "-".repeat(header.len()), row);

        assert!(parse_winget_upgrade_table(&sample).is_empty());
    }

    #[test]
    fn accepts_only_valid_guid_shapes_for_windows_power_plans() {
        assert!(is_guid("381b4222-f694-41f0-9685-ff5bb260df2e"));
        assert!(!is_guid("381b4222-f694-41f0-9685-ff5bb260df2"));
        assert!(!is_guid("zzzzzzzz-f694-41f0-9685-ff5bb260df2e"));
    }
}
