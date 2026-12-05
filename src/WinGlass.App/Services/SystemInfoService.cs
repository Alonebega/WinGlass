using System.Diagnostics;
using System.Security.Principal;
using Microsoft.Win32;
using System.Text.Json;
using WinGlass.Models;

namespace WinGlass.Services;

public sealed class SystemInfoService
{
    public bool IsAdministrator()
    {
        try { return new WindowsPrincipal(WindowsIdentity.GetCurrent()).IsInRole(WindowsBuiltInRole.Administrator); }
        catch { return false; }
    }

    public async Task<SystemSnapshot> GetSnapshotAsync(CancellationToken ct = default)
    {
        using var os = Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Windows NT\CurrentVersion");
        var edition = os?.GetValue("ProductName")?.ToString() ?? "Windows";
        var version = os?.GetValue("DisplayVersion")?.ToString() ?? os?.GetValue("ReleaseId")?.ToString() ?? "Unknown";
        var build = os?.GetValue("CurrentBuildNumber")?.ToString() ?? "Unknown";

        string cpu = Environment.GetEnvironmentVariable("PROCESSOR_IDENTIFIER") ?? "Unknown CPU";
        string gpu = "Unknown GPU";
        string memory = "Unknown";
        var drivers = new List<DriverItem>();
        try
        {
            var script = @"
$cpu = (Get-CimInstance Win32_Processor | Select-Object -First 1 -ExpandProperty Name)
$cs = Get-CimInstance Win32_ComputerSystem
$gpu = @(Get-CimInstance Win32_VideoController | Select-Object Name, DriverVersion, DriverDate, AdapterRAM)
$drv = @(Get-CimInstance Win32_PnPSignedDriver | Where-Object { $_.DeviceClass -eq 'DISPLAY' } | Select-Object DeviceName, Manufacturer, DriverVersion, DriverDate, InfName)
[pscustomobject]@{ Cpu=$cpu; MemoryBytes=[int64]$cs.TotalPhysicalMemory; Gpus=$gpu; Drivers=$drv } | ConvertTo-Json -Depth 5 -Compress";
            var result = await ProcessRunner.PowerShellAsync(script, 60, ct);
            using var json = JsonDocument.Parse(result.StandardOutput.Trim());
            var root = json.RootElement;
            if (root.TryGetProperty("Cpu", out var c) && c.ValueKind == JsonValueKind.String) cpu = c.GetString() ?? cpu;
            if (root.TryGetProperty("MemoryBytes", out var m) && m.TryGetInt64(out var bytes)) memory = $"{bytes / 1024d / 1024d / 1024d:0.0} GB";
            if (root.TryGetProperty("Gpus", out var gpus))
            {
                var names = new List<string>();
                if (gpus.ValueKind == JsonValueKind.Array)
                {
                    foreach (var g in gpus.EnumerateArray())
                        if (g.TryGetProperty("Name", out var gpuName)) names.Add(gpuName.GetString() ?? "");
                }
                else if (gpus.ValueKind == JsonValueKind.Object && gpus.TryGetProperty("Name", out var singleName))
                {
                    names.Add(singleName.GetString() ?? "");
                }
                if (names.Count > 0) gpu = string.Join(" / ", names.Where(x => !string.IsNullOrWhiteSpace(x)));
            }
            if (root.TryGetProperty("Drivers", out var ds))
            {
                JsonElement[] items = ds.ValueKind == JsonValueKind.Array ? ds.EnumerateArray().ToArray() : new[] { ds };
                foreach (var d in items)
                    drivers.Add(new DriverItem(Get(d, "DeviceName"), Get(d, "Manufacturer"), Get(d, "DriverVersion"), Get(d, "DriverDate"), Get(d, "InfName")));
            }
        }
        catch { }

        var drives = DriveInfo.GetDrives().Where(d => d.IsReady && d.DriveType is DriveType.Fixed or DriveType.Removable)
            .Select(d => new DriveInfoItem(d.Name, Safe(() => d.VolumeLabel), Safe(() => d.DriveFormat),
                SafeLong(() => d.TotalSize), SafeLong(() => d.AvailableFreeSpace))).ToList();

        return new SystemSnapshot(Environment.MachineName, edition, version, build, cpu, gpu, memory,
            IsAdministrator(), drives, drivers);
    }

    private static string Get(JsonElement e, string key) => e.TryGetProperty(key, out var v) ? v.ToString() : "";
    private static string Safe(Func<string> f) { try { return f(); } catch { return ""; } }
    private static long SafeLong(Func<long> f) { try { return f(); } catch { return 0; } }
}
