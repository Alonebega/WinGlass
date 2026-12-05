# WinGlass Security Model (0.1.0 Beta)

## Trust boundaries

- The HTML UI can request only named actions through `AppBridge`; it cannot pass arbitrary shell commands.
- PowerShell scripts are authored as fixed strings and passed using `-EncodedCommand`; paths are not interpolated into scripts.
- Quarantine accepts only a finding ID produced by the most recent scan. The service re-hashes the current file and re-checks protected paths.
- Game folders selected by the user are stored in local config. Known launcher/game path patterns are automatically classified as read-only.
- The local rule set contains SHA-256 indicators only. No executable signature or rule code is downloaded or run.
- Cleanup has a fixed allow-list of three temporary locations. The UI cannot submit arbitrary filesystem paths.
- Registry changes are drawn from a static allow-list; no free-form registry path or value is accepted.

## Current detection classes

- SHA-256 match from locally imported rules.
- EICAR test-file signature.
- Disguised double extension (for executable file types).
- Selected suspicious scripting tokens.
- Unsigned executable located in selected writable folders.
- High-entropy unsigned executable sample.
- Run/RunOnce and Scheduled Task commands with suspicious writable-path or encoded/hidden execution patterns.

Heuristics are signals, not proof. An unsigned file, packed application, game mod, trainer, or crack can be legitimate. No file is deleted automatically.

## Quarantine states

1. File must appear in the last scan's in-memory findings.
2. Protected paths are rejected.
3. The file is hashed again and compared with the recorded SHA-256.
4. A copy is made into the local quarantine folder and hashed again.
5. Quarantine metadata is written, then the source is removed.
6. Restore verifies the quarantined hash and writes back to the original path (or a timestamped alternate name if the original path is occupied).

Permanent deletion is a separate action in the quarantine UI and requires a second confirmation.

## Explicit non-goals in this release

- Real-time protection or kernel file-system minifilter.
- Cloud reputation or automatic signature feed download.
- Automatic disable/removal of startup entries or scheduled tasks.
- Automatic game DLL replacement, mod injection, or anti-cheat bypass.
- Automatic third-party driver download/install.
- Disabling Windows Defender, Windows Update, Firewall, UAC, or other core protection.
