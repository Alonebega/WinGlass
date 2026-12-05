using System.Diagnostics;
using System.Text.Json;
using WinGlass.Models;

namespace WinGlass.Services;

public sealed class DriverService
{
    public async Task<IReadOnlyList<DriverItem>> GetInstalledDriversAsync(CancellationToken ct = default)
    {
        const string script = @"Get-CimInstance Win32_PnPSignedDriver | Select-Object -First 500 DeviceName, Manufacturer, DriverVersion, DriverDate, InfName, DeviceClass | ConvertTo-Json -Depth 3 -Compress";
        var result = await ProcessRunner.PowerShellAsync(script, 120, ct);
        if (result.ExitCode != 0) throw new InvalidOperationException(result.StandardError.Trim());
        using var doc = JsonDocument.Parse(result.StandardOutput.Trim());
        var root = doc.RootElement;
        var items = root.ValueKind == JsonValueKind.Array ? root.EnumerateArray().ToArray() : new[] { root };
        return items.Select(d => new DriverItem(Get(d, "DeviceName"), Get(d, "Manufacturer"), Get(d, "DriverVersion"), Get(d, "DriverDate"), Get(d, "InfName"), Get(d, "DeviceClass")))
            .Where(x => !string.IsNullOrWhiteSpace(x.DeviceName)).OrderBy(x => x.DeviceClass).ThenBy(x => x.DeviceName).ToList();
    }

    public void OpenOptionalUpdates() => Process.Start(new ProcessStartInfo("ms-settings:windowsupdate-optionalupdates") { UseShellExecute = true });
    public void OpenWindowsUpdate() => Process.Start(new ProcessStartInfo("ms-settings:windowsupdate") { UseShellExecute = true });

    public static readonly IReadOnlyList<object> OfficialSources = new object[]
    {
        new { name = "AMD Software: Adrenalin Edition", url = "https://www.amd.com/en/support/download/drivers.html" },
        new { name = "NVIDIA Drivers", url = "https://www.nvidia.com/Download/index.aspx" },
        new { name = "Intel Driver & Support Assistant", url = "https://www.intel.com/content/www/us/en/support/detect.html" }
    };

    private static string Get(JsonElement e, string key) => e.TryGetProperty(key, out var v) ? v.ToString() : "";
}
