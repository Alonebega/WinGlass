using System.Text.RegularExpressions;

namespace WinGlass.Services;

public sealed class PowerPlanService(AppDataStore store)
{
    public async Task<object> EnableHighPerformanceAsync()
    {
        var active = await ProcessRunner.RunAsync("powercfg.exe", ["/getactivescheme"], 30);
        var current = Regex.Match(active.StandardOutput, @"[0-9a-fA-F-]{36}").Value;
        if (string.IsNullOrWhiteSpace(current)) throw new InvalidOperationException("Could not determine the active power plan.");
        var list = await ProcessRunner.RunAsync("powercfg.exe", ["/list"], 30);
        var plan = list.StandardOutput.Split('\n').FirstOrDefault(line =>
            line.Contains("8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c", StringComparison.OrdinalIgnoreCase) ||
            line.Contains("e9a42b02-d5df-448d-aa00-03f14749eb61", StringComparison.OrdinalIgnoreCase) ||
            line.Contains("High performance", StringComparison.OrdinalIgnoreCase) ||
            line.Contains("Ultimate Performance", StringComparison.OrdinalIgnoreCase));
        if (plan is null) throw new InvalidOperationException("A High performance / Ultimate Performance plan is not available on this PC.");
        var match = Regex.Match(plan, @"[0-9a-fA-F-]{36}");
        if (!match.Success) throw new InvalidOperationException("Could not read the high-performance plan identifier.");
        var backupPath = Path.Combine(store.Root, "previous-power-plan.txt");
        if (!File.Exists(backupPath)) File.WriteAllText(backupPath, current);
        var applied = await ProcessRunner.RunAsync("powercfg.exe", ["/setactive", match.Value], 30);
        if (applied.ExitCode != 0) throw new InvalidOperationException(applied.StandardError + applied.StandardOutput);
        return new { previousPlan = current, activePlan = match.Value, name = plan.Trim() };
    }

    public async Task<object> RestorePreviousAsync()
    {
        var path = Path.Combine(store.Root, "previous-power-plan.txt");
        if (!File.Exists(path)) throw new InvalidOperationException("No previous power plan is stored.");
        var id = File.ReadAllText(path).Trim();
        if (!Regex.IsMatch(id, @"^[0-9a-fA-F-]{36}$")) throw new InvalidOperationException("Saved power plan identifier is invalid.");
        var result = await ProcessRunner.RunAsync("powercfg.exe", ["/setactive", id], 30);
        if (result.ExitCode != 0) throw new InvalidOperationException(result.StandardError + result.StandardOutput);
        File.Delete(path);
        return new { restoredPlan = id };
    }
}
