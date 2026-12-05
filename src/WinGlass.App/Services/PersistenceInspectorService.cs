using System.Text.Json;
using WinGlass.Models;

namespace WinGlass.Services;

public sealed class PersistenceInspectorService
{
    public async Task<IReadOnlyList<PersistenceFinding>> InspectAsync(CancellationToken ct = default)
    {
        const string script = @"
$ErrorActionPreference = 'SilentlyContinue'
$items = New-Object System.Collections.Generic.List[object]
$runPaths = @(
 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run',
 'HKCU:\Software\Microsoft\Windows\CurrentVersion\RunOnce',
 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Run',
 'HKLM:\Software\Microsoft\Windows\CurrentVersion\RunOnce',
 'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Run'
)
foreach ($path in $runPaths) {
 if (Test-Path $path) {
  $p = Get-ItemProperty -Path $path
  foreach ($prop in $p.PSObject.Properties) {
   if ($prop.Name -notmatch '^PS') { $items.Add([pscustomobject]@{Name=$prop.Name;Source='Run key';Command=[string]$prop.Value}) }
  }
 }
}
try {
 Get-ScheduledTask | Where-Object { $_.State -ne 'Disabled' } | ForEach-Object {
  $task = $_
  foreach ($action in $task.Actions) {
   $cmd = ([string]$action.Execute + ' ' + [string]$action.Arguments).Trim()
   if ($cmd) { $items.Add([pscustomobject]@{Name=($task.TaskPath + $task.TaskName);Source='Scheduled Task';Command=$cmd}) }
  }
 }
} catch {}
[pscustomobject]@{Items=@($items)} | ConvertTo-Json -Depth 5 -Compress";
        var result = await ProcessRunner.PowerShellAsync(script, 180, ct);
        if (result.ExitCode != 0 && string.IsNullOrWhiteSpace(result.StandardOutput))
            throw new InvalidOperationException("Persistence inspection failed: " + result.StandardError.Trim());
        using var doc = JsonDocument.Parse(result.StandardOutput.Trim());
        var root = doc.RootElement;
        if (!root.TryGetProperty("Items", out var values) || values.ValueKind != JsonValueKind.Array) return [];
        var findings = new List<PersistenceFinding>();
        foreach (var item in values.EnumerateArray())
        {
            var name = Get(item, "Name");
            var source = Get(item, "Source");
            var command = Get(item, "Command");
            if (string.IsNullOrWhiteSpace(command)) continue;
            int score = 0;
            var reasons = new List<string>();
            if (ContainsAny(command, "\\AppData\\Local\\Temp\\", "\\Downloads\\", "\\Users\\Public\\", "\\Temp\\"))
            { score += 50; reasons.Add("Command runs from a user-writable temporary location"); }
            if (ContainsAny(command, "-enc ", "-encodedcommand", "FromBase64String", "DownloadString(", "IEX(", "WindowStyle Hidden", "-w hidden"))
            { score += 45; reasons.Add("Command includes encoded, hidden or download/execute behavior"); }
            if (score == 0) continue;
            findings.Add(new PersistenceFinding(name, source, command, score >= 70 ? "High" : "Review", string.Join("; ", reasons)));
        }
        return findings.OrderByDescending(x => x.Risk == "High").ThenBy(x => x.Name).ToList();
    }

    private static bool ContainsAny(string value, params string[] tokens) => tokens.Any(t => value.Contains(t, StringComparison.OrdinalIgnoreCase));
    private static string Get(JsonElement element, string name) => element.TryGetProperty(name, out var value) ? value.ToString() : "";
}
