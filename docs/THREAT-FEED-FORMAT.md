# Threat indicator import format

WinGlass imports local SHA-256 indicators from JSON. The selected file must contain a top-level `sha256` array.

```json
{
  "format": "WinGlass-Local-SHA256-v1",
  "source": "Name of a trusted feed",
  "updatedUtc": "2026-12-05T00:00:00Z",
  "sha256": [
    "0123456789ABCDEF0123456789ABCDEF0123456789ABCDEF0123456789ABCDEF"
  ]
}
```

Only 64-character hexadecimal values are imported. New hashes are merged with the existing local database and stored under `%LOCALAPPDATA%\\WinGlass\\threat-rules.json`.

Important: WinGlass does not currently fetch an online threat feed. Verify the publisher, transport, licensing and freshness of any downloaded list yourself before importing it. A bad indicator list can create false positives.
