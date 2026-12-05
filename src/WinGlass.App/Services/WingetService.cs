using System.Text.RegularExpressions;
using WinGlass.Models;

namespace WinGlass.Services;

public sealed class WingetService
{
    public async Task<IReadOnlyList<InstalledAppUpdate>> GetAvailableUpdatesAsync(CancellationToken ct = default)
    {
        var result = await ProcessRunner.RunAsync("winget.exe", ["upgrade"], 240, ct);
        if (result.ExitCode != 0 && string.IsNullOrWhiteSpace(result.StandardOutput))
            throw new InvalidOperationException("WinGet نتوانست فهرست به‌روزرسانی‌ها را بخواند. مطمئن شوید App Installer به‌روز است. " + result.StandardError.Trim());

        var updates = new List<InstalledAppUpdate>();
        foreach (var line in result.StandardOutput.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            if (line.StartsWith("Name", StringComparison.OrdinalIgnoreCase) || line.StartsWith("---") ||
                line.Contains("upgrades available", StringComparison.OrdinalIgnoreCase) || line.StartsWith("The source", StringComparison.OrdinalIgnoreCase)) continue;
            var columns = Regex.Split(line.Trim(), @"\s{2,}").Where(x => !string.IsNullOrWhiteSpace(x)).ToArray();
            if (columns.Length >= 4 && columns[1].Contains('.') && !columns[1].Equals("Id", StringComparison.OrdinalIgnoreCase))
            {
                updates.Add(new InstalledAppUpdate(columns[0], columns[1], columns[2], columns[3], columns.Length > 4 ? columns[4] : ""));
            }
        }
        return updates;
    }

    public async Task<ProcessResult> UpgradeAllAsync(CancellationToken ct = default)
    {
        // No --silent: installers may show their own UI and reboot behavior remains under vendor control.
        return await ProcessRunner.RunAsync("winget.exe",
            ["upgrade", "--all", "--accept-source-agreements", "--accept-package-agreements"], 3600, ct);
    }
}
