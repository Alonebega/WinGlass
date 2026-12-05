using WinGlass.Models;

namespace WinGlass.Services;

public sealed class CleanupService(AppDataStore store, SecurityScanner scanner)
{
    private sealed record Target(string Id, string Title, string Path, bool Default, string Safety);

    private List<Target> GetTargets()
    {
        var userTemp = Path.GetTempPath();
        var windowsTemp = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "Temp");
        var crashDumps = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "CrashDumps");
        var targets = new List<Target>
        {
            new("user-temp", "User temporary files", userTemp, true, "Temporary files only; files currently in use are skipped"),
            new("windows-temp", "Windows temporary files", windowsTemp, false, "May require administrator rights; locked files are skipped"),
            new("crash-dumps", "User crash dump files", crashDumps, false, "Diagnostic dump files; review before cleaning")
        };
        return targets.Where(t => Directory.Exists(t.Path)).ToList();
    }

    public IReadOnlyList<CleanupItem> Preview()
    {
        return GetTargets().Select(t =>
        {
            var (bytes, count) = Measure(t.Path);
            return new CleanupItem(t.Id, t.Title, t.Path, bytes, count, t.Default, t.Safety);
        }).ToList();
    }

    public CleanupResult Clean(IEnumerable<string> selectedIds, AppConfig config)
    {
        var selected = selectedIds.ToHashSet(StringComparer.OrdinalIgnoreCase);
        var targets = GetTargets().Where(t => selected.Contains(t.Id)).ToList();
        long freed = 0;
        int deleted = 0, skipped = 0;
        var notes = new List<string>();
        foreach (var target in targets)
        {
            if (scanner.IsProtectedPath(target.Path, config))
            {
                notes.Add($"Skipped protected path: {target.Path}");
                continue;
            }
            try
            {
                foreach (var file in Directory.EnumerateFiles(target.Path, "*", new EnumerationOptions
                { RecurseSubdirectories = true, IgnoreInaccessible = true, AttributesToSkip = FileAttributes.ReparsePoint }))
                {
                    try
                    {
                        if (scanner.IsProtectedPath(file, config)) { skipped++; continue; }
                        var length = new FileInfo(file).Length;
                        File.Delete(file);
                        freed += length;
                        deleted++;
                    }
                    catch { skipped++; }
                }
                foreach (var dir in Directory.EnumerateDirectories(target.Path, "*", new EnumerationOptions
                { RecurseSubdirectories = true, IgnoreInaccessible = true, AttributesToSkip = FileAttributes.ReparsePoint }).OrderByDescending(x => x.Length))
                {
                    try { if (!Directory.EnumerateFileSystemEntries(dir).Any()) Directory.Delete(dir, false); } catch { }
                }
            }
            catch (Exception ex) { notes.Add($"{target.Title}: {ex.Message}"); }
        }
        if (targets.Count == 0) notes.Add("No cleanup target was selected.");
        return new CleanupResult(freed, deleted, skipped, notes);
    }

    private static (long Bytes, int Count) Measure(string path)
    {
        long bytes = 0; int count = 0;
        try
        {
            foreach (var file in Directory.EnumerateFiles(path, "*", new EnumerationOptions
            { RecurseSubdirectories = true, IgnoreInaccessible = true, AttributesToSkip = FileAttributes.ReparsePoint }))
            {
                try { bytes += new FileInfo(file).Length; count++; } catch { }
            }
        }
        catch { }
        return (bytes, count);
    }
}
