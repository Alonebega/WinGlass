# Windows validation checklist

This checklist is required before treating WinGlass as a production security or tuning utility. The repository currently contains source code only; no Windows build or real-machine test has been completed in the authoring environment.

## Build and startup

- [ ] Install .NET 10 SDK and the Evergreen WebView2 Runtime.
- [ ] Run `dotnet restore` and `dotnet build -c Release` on Windows 10/11 x64.
- [ ] Start normally and confirm the UI opens without elevation.
- [ ] Run as Administrator and verify the app reports elevated status.
- [ ] Test both Persian RTL and English LTR, different scaling settings, and window resizing.
- [ ] Check the console/logs for WebView2, PowerShell, and WinGet failures.

## Read-only inventory and scanning

- [ ] Compare CPU, GPU, RAM and fixed/removable-drive inventory with Windows Settings / Device Manager.
- [ ] Test quick scan with clean test files, a harmless EICAR test file, and a known test hash in an isolated VM.
- [ ] Validate full scan across more than one fixed drive and confirm inaccessible/system/oversize files are skipped safely.
- [ ] Review every heuristic alert for false positives; do not assume a high score proves malware.
- [ ] Confirm game-library paths are reported as protected and the quarantine action is unavailable.
- [ ] Test custom protected folders, nested folders, and path case variations.
- [ ] Review Run/RunOnce and Scheduled Task results; confirm this feature does not modify entries.

## Quarantine and recovery

- [ ] Snapshot a disposable VM before testing.
- [ ] Quarantine a harmless sample file and confirm its SHA-256 is preserved.
- [ ] Restore the sample and verify the restored hash and path.
- [ ] Test name collisions, locked files, interrupted operations, and manifest-write failures.
- [ ] Confirm permanent deletion requires the UI confirmation and affects only the selected quarantine item.

## Optimization and cleanup

- [ ] Confirm System Protection is enabled and Restore Point creation succeeds before any registry write.
- [ ] Force Restore Point creation to fail and verify no registry values change.
- [ ] Apply each allowlisted tweak individually and verify the saved registry backup restores the exact old type/value.
- [ ] Confirm cleanup preview counts and sizes before action.
- [ ] Test locked files, access-denied files, and protected game folders; they must be skipped.
- [ ] Verify user data, installed application folders, Windows.old, and game libraries are not targeted.

## Games, applications and drivers

- [ ] Test a game folder with known DLSS / FSR / XeSS DLLs and verify versions, hashes and signature indicators.
- [ ] Confirm no game DLL is replaced or deleted.
- [ ] Run `winget upgrade` and compare the parsed table to actual WinGet output under different Windows locales.
- [ ] Test one package upgrade in a disposable environment before using `upgrade --all`.
- [ ] Compare the driver list against Device Manager and ensure official update links resolve to the correct vendor pages.
- [ ] Verify Windows Update and optional-driver links open correctly.

## Release gate

Do not advertise WinGlass as antivirus-grade protection until a maintained threat-intelligence feed, signature validation, false-positive process, isolated malware-analysis strategy, and independent security review exist. Do not automate third-party game DLL replacement or driver installation until compatibility and rollback are validated per device/game build.
