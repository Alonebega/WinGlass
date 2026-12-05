using Microsoft.Win32;
using System.Text.Json;

namespace WinGlass.Services;

public sealed class SystemOptimizationService(AppDataStore store, SystemInfoService systemInfo)
{
    private sealed record Tweak(string Id, RegistryHive Hive, string Key, string Name, int Value, string Title);
    private sealed record RegistrySnapshot(string Id, RegistryHive Hive, string Key, string Name, bool Existed, string? OldValueJson, RegistryValueKind? Kind);

    private static readonly Tweak[] Tweaks =
    {
        new("disable-ad-id", RegistryHive.CurrentUser, @"Software\Microsoft\Windows\CurrentVersion\AdvertisingInfo", "Enabled", 0, "Disable advertising ID"),
        new("disable-tips", RegistryHive.CurrentUser, @"Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager", "SubscribedContent-338389Enabled", 0, "Disable Windows tips and suggestions"),
        new("disable-start-promos", RegistryHive.CurrentUser, @"Software\Microsoft\Windows\CurrentVersion\ContentDeliveryManager", "SubscribedContent-338388Enabled", 0, "Reduce Start menu promotional suggestions"),
        new("disable-game-dvr", RegistryHive.CurrentUser, @"System\GameConfigStore", "GameDVR_Enabled", 0, "Disable background Game DVR capture"),
        new("enable-game-mode", RegistryHive.CurrentUser, @"Software\Microsoft\GameBar", "AutoGameModeEnabled", 1, "Enable Windows Game Mode"),
        new("enable-game-mode-allow", RegistryHive.CurrentUser, @"Software\Microsoft\GameBar", "AllowAutoGameMode", 1, "Allow automatic Game Mode")
    };

    public IReadOnlyList<object> GetTweaks() => Tweaks.Select(t => (object)new { id = t.Id, title = t.Title }).ToList();

    public async Task<string> ApplyAsync(IEnumerable<string> ids)
    {
        if (!systemInfo.IsAdministrator())
            throw new InvalidOperationException("برای ساخت Restore Point باید برنامه را با Run as administrator اجرا کنید.");
        var selected = ids.ToHashSet(StringComparer.OrdinalIgnoreCase);
        var tweaks = Tweaks.Where(t => selected.Contains(t.Id)).ToList();
        if (tweaks.Count == 0) throw new InvalidOperationException("هیچ تغییری انتخاب نشده است.");

        var backup = new List<RegistrySnapshot>();
        foreach (var tweak in tweaks)
        {
            using var baseKey = RegistryKey.OpenBaseKey(tweak.Hive, RegistryView.Registry64);
            using var key = baseKey.OpenSubKey(tweak.Key, writable: false);
            object? old = null;
            RegistryValueKind? kind = null;
            if (key is not null && key.GetValueNames().Contains(tweak.Name, StringComparer.OrdinalIgnoreCase))
            {
                old = key.GetValue(tweak.Name, null, RegistryValueOptions.DoNotExpandEnvironmentNames);
                kind = key.GetValueKind(tweak.Name);
            }
            backup.Add(new RegistrySnapshot(tweak.Id, tweak.Hive, tweak.Key, tweak.Name, old is not null, old is null ? null : JsonSerializer.Serialize(old, old.GetType()), kind));
        }

        var restorePointScript = @"$ErrorActionPreference = 'Stop'
try {
  Checkpoint-Computer -Description 'WinGlass before optimization' -RestorePointType 'MODIFY_SETTINGS'
  exit 0
} catch {
  [Console]::Error.WriteLine($_.Exception.ToString())
  exit 1
}";
        var rp = await ProcessRunner.PowerShellAsync(restorePointScript, 180);
        if (rp.ExitCode != 0)
            throw new InvalidOperationException("Restore Point ساخته نشد؛ هیچ تغییری اعمال نشد. " + (rp.StandardError + rp.StandardOutput).Trim());

        var backupPath = Path.Combine(store.BackupsDirectory, "registry-" + DateTime.UtcNow.ToString("yyyyMMdd-HHmmss-fff") + ".json");
        File.WriteAllText(backupPath, JsonSerializer.Serialize(backup, new JsonSerializerOptions { WriteIndented = true }));

        try
        {
            foreach (var tweak in tweaks)
            {
                using var baseKey = RegistryKey.OpenBaseKey(tweak.Hive, RegistryView.Registry64);
                using var key = baseKey.CreateSubKey(tweak.Key, writable: true)
                    ?? throw new InvalidOperationException("Could not open the registry key for writing: " + tweak.Key);
                key.SetValue(tweak.Name, tweak.Value, RegistryValueKind.DWord);
            }
        }
        catch
        {
            RestoreSnapshots(backup);
            throw;
        }
        return backupPath;
    }

    public string RestoreLatest()
    {
        var file = Directory.EnumerateFiles(store.BackupsDirectory, "registry-*.json").OrderByDescending(File.GetLastWriteTimeUtc).FirstOrDefault()
            ?? throw new InvalidOperationException("No registry backup found.");
        var snapshots = JsonSerializer.Deserialize<List<RegistrySnapshot>>(File.ReadAllText(file)) ?? [];
        RestoreSnapshots(snapshots);
        return file;
    }

    private static void RestoreSnapshots(IEnumerable<RegistrySnapshot> snapshots)
    {
        foreach (var snapshot in snapshots)
        {
            using var baseKey = RegistryKey.OpenBaseKey(snapshot.Hive, RegistryView.Registry64);
            using var key = baseKey.CreateSubKey(snapshot.Key, writable: true)
                ?? throw new InvalidOperationException("Could not open the registry key for rollback: " + snapshot.Key);
            if (snapshot.Existed && snapshot.OldValueJson is not null && snapshot.Kind is not null)
            {
                var restored = DeserializeRegistryValue(snapshot.OldValueJson, snapshot.Kind.Value);
                if (restored is not null) key.SetValue(snapshot.Name, restored, snapshot.Kind.Value);
            }
            else key.DeleteValue(snapshot.Name, throwOnMissingValue: false);
        }
    }

    private static object? DeserializeRegistryValue(string json, RegistryValueKind kind)
    {
        using var doc = JsonDocument.Parse(json);
        var root = doc.RootElement;
        return kind switch
        {
            RegistryValueKind.DWord => root.GetInt32(),
            RegistryValueKind.QWord => root.GetInt64(),
            RegistryValueKind.String or RegistryValueKind.ExpandString => root.GetString(),
            RegistryValueKind.MultiString => root.EnumerateArray().Select(x => x.GetString() ?? "").ToArray(),
            RegistryValueKind.Binary => root.GetBytesFromBase64(),
            _ => throw new InvalidOperationException($"Unsupported registry value kind: {kind}")
        };
    }
}
