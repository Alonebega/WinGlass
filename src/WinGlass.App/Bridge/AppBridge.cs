using System.Diagnostics;
using System.Text.Json;
using System.Windows;
using Microsoft.Win32;
using WinGlass.Models;
using WinGlass.Services;

namespace WinGlass.Bridge;

public sealed class AppBridge
{
    private readonly Window _window;
    private readonly AppDataStore _store;
    private readonly SystemInfoService _system = new();
    private readonly SecurityScanner _scanner;
    private readonly QuarantineService _quarantine;
    private readonly CleanupService _cleanup;
    private readonly SystemOptimizationService _optimizer;
    private readonly GameInspectorService _games;
    private readonly WingetService _winget = new();
    private readonly DriverService _drivers;
    private readonly PowerPlanService _powerPlans;
    private readonly PersistenceInspectorService _persistence = new();
    private readonly Dictionary<string, ScanFinding> _lastFindings = new(StringComparer.OrdinalIgnoreCase);

    public AppBridge(Window window, AppDataStore store)
    {
        _window = window;
        _store = store;
        _scanner = new SecurityScanner(store);
        _quarantine = new QuarantineService(store, _scanner);
        _cleanup = new CleanupService(store, _scanner);
        _optimizer = new SystemOptimizationService(store, _system);
        _games = new GameInspectorService();
        _drivers = new DriverService();
        _powerPlans = new PowerPlanService(store);
    }

    public async Task<object> HandleAsync(JsonElement request)
    {
        var id = GetString(request, "id");
        var action = GetString(request, "action");
        var payload = request.TryGetProperty("payload", out var p) ? p : default;
        try
        {
            object data = action switch
            {
                "getSnapshot" => await _system.GetSnapshotAsync(),
                "scanQuick" => await ScanAsync(false),
                "scanFull" => await ScanAsync(true),
                "inspectPersistence" => await _persistence.InspectAsync(),
                "quarantine" => await QuarantineAsync(payload),
                "getQuarantine" => _quarantine.List(),
                "restoreQuarantine" => await RestoreQuarantineAsync(payload),
                "deleteQuarantine" => DeleteQuarantine(payload),
                "getCleanupPreview" => await Task.Run(() => _cleanup.Preview()),
                "clean" => await Clean(payload),
                "getTweaks" => _optimizer.GetTweaks(),
                "applyTweaks" => await ApplyTweaksAsync(payload),
                "restoreTweaks" => _optimizer.RestoreLatest(),
                "pickGameFolder" => PickGameFolder(),
                "inspectGame" => await InspectGameAsync(payload),
                "getUpdates" => await _winget.GetAvailableUpdatesAsync(),
                "applyUpdates" => await ApplyUpdatesAsync(),
                "getGraphicsDrivers" => await _drivers.GetInstalledDriversAsync(),
                "openOptionalDriverUpdates" => OpenOptionalDriverUpdates(),
                "openWindowsUpdate" => OpenWindowsUpdate(),
                "addProtectedFolder" => AddProtectedFolder(),
                "removeProtectedFolder" => RemoveProtectedFolder(payload),
                "getProtectedFolders" => _store.LoadConfig().ProtectedGameFolders,
                "getAdminState" => new { isAdministrator = _system.IsAdministrator() },
                "importThreatRules" => ImportThreatRules(),
                "getRuleCount" => new { count = _scanner.GetLocalRuleCount() },
                "enableHighPerformance" => await _powerPlans.EnableHighPerformanceAsync(),
                "restorePowerPlan" => await _powerPlans.RestorePreviousAsync(),
                "enableGamingMode" => await ApplyGamingModeAsync(),
                "openOfficialSource" => OpenOfficialSource(payload),
                _ => throw new InvalidOperationException("Unknown action: " + action)
            };
            return new { type = "response", id, action, success = true, data };
        }
        catch (Exception ex)
        {
            return new { type = "response", id, action, success = false, error = ex.Message };
        }
    }

    private async Task<ScanResult> ScanAsync(bool full)
    {
        var config = _store.LoadConfig();
        var result = await Task.Run(() => _scanner.ScanAsync(full, config));
        _lastFindings.Clear();
        foreach (var item in result.Items) _lastFindings[item.Id] = item;
        return result;
    }

    private async Task<object> QuarantineAsync(JsonElement payload)
    {
        var findingId = GetString(payload, "findingId");
        if (string.IsNullOrWhiteSpace(findingId) || !_lastFindings.TryGetValue(findingId, out var candidate))
            throw new InvalidOperationException("نتیجهٔ اسکن معتبر یا متعلق به آخرین اسکن نیست؛ دوباره اسکن کنید.");
        var config = _store.LoadConfig();
        if (candidate.IsProtected || _scanner.IsProtectedPath(candidate.Path, config))
            throw new InvalidOperationException("این مسیر محافظت‌شده است و قرنطینه نمی‌شود.");
        var result = await _quarantine.QuarantineAsync(candidate, config);
        _lastFindings.Remove(findingId);
        return result;
    }

    private async Task<object> RestoreQuarantineAsync(JsonElement payload)
    {
        await _quarantine.RestoreAsync(GetString(payload, "id"));
        return new { restored = true };
    }

    private object DeleteQuarantine(JsonElement payload)
    {
        _quarantine.DeletePermanently(GetString(payload, "id"));
        return new { deleted = true };
    }

    private async Task<object> Clean(JsonElement payload)
    {
        var ids = payload.TryGetProperty("ids", out var a) && a.ValueKind == JsonValueKind.Array
            ? a.EnumerateArray().Select(x => x.GetString() ?? "").ToArray() : [];
        var config = _store.LoadConfig();
        return await Task.Run(() => _cleanup.Clean(ids, config));
    }

    private async Task<object> ApplyTweaksAsync(JsonElement payload)
    {
        var ids = payload.TryGetProperty("ids", out var a) && a.ValueKind == JsonValueKind.Array
            ? a.EnumerateArray().Select(x => x.GetString() ?? "").ToArray() : [];
        return new { backupPath = await _optimizer.ApplyAsync(ids) };
    }

    private string? PickGameFolder()
    {
        var result = _window.Dispatcher.Invoke(() =>
        {
            var dialog = new OpenFolderDialog { Title = "Select a game folder", Multiselect = false };
            return dialog.ShowDialog(_window) == true ? dialog.FolderName : null;
        });
        if (!string.IsNullOrWhiteSpace(result))
        {
            var config = _store.LoadConfig();
            var full = Path.GetFullPath(result);
            if (!config.ProtectedGameFolders.Contains(full, StringComparer.OrdinalIgnoreCase)) config.ProtectedGameFolders.Add(full);
            _store.SaveConfig(config);
        }
        return result;
    }

    private async Task<GameInspection> InspectGameAsync(JsonElement payload)
    {
        var folder = GetString(payload, "folder");
        var config = _store.LoadConfig();
        var result = await Task.Run(() => _games.InspectAsync(folder, config));
        _store.SaveConfig(config);
        return result;
    }

    private async Task<ProcessResult> ApplyUpdatesAsync()
    {
        var result = await _winget.UpgradeAllAsync();
        return result;
    }

    private object OpenOptionalDriverUpdates() { _drivers.OpenOptionalUpdates(); return new { opened = true }; }
    private object OpenWindowsUpdate() { _drivers.OpenWindowsUpdate(); return new { opened = true }; }

    private string? AddProtectedFolder()
    {
        var folder = PickGameFolder();
        if (string.IsNullOrWhiteSpace(folder)) return null;
        var config = _store.LoadConfig();
        var full = Path.GetFullPath(folder);
        if (!config.ProtectedGameFolders.Contains(full, StringComparer.OrdinalIgnoreCase)) config.ProtectedGameFolders.Add(full);
        _store.SaveConfig(config);
        return full;
    }

    private object RemoveProtectedFolder(JsonElement payload)
    {
        var folder = GetString(payload, "path");
        var config = _store.LoadConfig();
        config.ProtectedGameFolders.RemoveAll(p => p.Equals(folder, StringComparison.OrdinalIgnoreCase));
        _store.SaveConfig(config);
        return config.ProtectedGameFolders;
    }

    private object ImportThreatRules()
    {
        var file = _window.Dispatcher.Invoke(() =>
        {
            var dialog = new OpenFileDialog { Title = "Import trusted SHA-256 indicators", Filter = "JSON files (*.json)|*.json|All files (*.*)|*.*", CheckFileExists = true, Multiselect = false };
            return dialog.ShowDialog(_window) == true ? dialog.FileName : null;
        });
        if (string.IsNullOrWhiteSpace(file)) return new { cancelled = true, imported = 0, total = _scanner.GetLocalRuleCount() };
        var imported = _scanner.ImportRules(file);
        return new { cancelled = false, imported, total = _scanner.GetLocalRuleCount() };
    }

    private async Task<object> ApplyGamingModeAsync()
    {
        var backup = await _optimizer.ApplyAsync(new[] { "enable-game-mode", "enable-game-mode-allow", "disable-game-dvr" });
        return new { backupPath = backup };
    }

    private object OpenOfficialSource(JsonElement payload)
    {
        var source = GetString(payload, "source");
        var allowed = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            ["amd"] = "https://www.amd.com/en/support/download/drivers.html",
            ["nvidia"] = "https://www.nvidia.com/Download/index.aspx",
            ["intel"] = "https://www.intel.com/content/www/us/en/support/detect.html",
            ["fsr"] = "https://github.com/GPUOpen-Effects/FidelityFX-FSR",
            ["xess"] = "https://github.com/intel/xess",
            ["dlss"] = "https://www.nvidia.com/en-us/geforce/technologies/dlss/"
        };
        if (!allowed.TryGetValue(source, out var url)) throw new InvalidOperationException("Unknown official source.");
        Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
        return new { opened = true, url };
    }

    private static string GetString(JsonElement e, string name) =>
        e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var p) ? p.ToString() : "";
    private static int GetInt(JsonElement e, string name) =>
        e.ValueKind == JsonValueKind.Object && e.TryGetProperty(name, out var p) && p.TryGetInt32(out var value) ? value : 0;
}
