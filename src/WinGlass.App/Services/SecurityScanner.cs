using System.IO;
using System.Diagnostics;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Text.Json;
using WinGlass.Models;

namespace WinGlass.Services;

public sealed class SecurityScanner(AppDataStore store)
{
    private const string Eicar = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";
    private static readonly string[] GameMarkers =
    {
        "\\steamapps\\common\\", "\\epic games\\", "\\gog galaxy\\games\\", "\\xboxgames\\",
        "\\riot games\\", "\\battle.net\\", "\\ubisoft game launcher\\games\\", "\\ea games\\",
        "\\my games\\", "\\games\\", "\\game library\\"
    };

    public async Task<ScanResult> ScanAsync(bool fullScan, AppConfig config, IProgress<ScanProgress>? progress = null,
        CancellationToken cancellationToken = default)
    {
        var timer = Stopwatch.StartNew();
        var roots = fullScan
            ? DriveInfo.GetDrives().Where(d => d.IsReady && d.DriveType is DriveType.Fixed or DriveType.Removable).Select(d => d.RootDirectory.FullName).ToList()
            : GetQuickLocations();
        var hashes = LoadHashes();
        var findings = new List<ScanFinding>();
        int scanned = 0;
        var lastProgress = Stopwatch.StartNew();

        foreach (var root in roots.Distinct(StringComparer.OrdinalIgnoreCase))
        {
            cancellationToken.ThrowIfCancellationRequested();
            if (!Directory.Exists(root)) continue;
            foreach (var file in EnumerateFilesSafe(root, fullScan))
            {
                cancellationToken.ThrowIfCancellationRequested();
                if (IsAlwaysSkipped(file)) continue;
                try
                {
                    var info = new FileInfo(file);
                    if (!info.Exists || info.Length > 200L * 1024 * 1024) continue;
                    scanned++;
                    var finding = await AnalyzeAsync(info, hashes, config, cancellationToken);
                    if (finding is not null) findings.Add(finding);
                }
                catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or System.Security.SecurityException) { }

                if (lastProgress.ElapsedMilliseconds > 400)
                {
                    progress?.Report(new ScanProgress(scanned, file, fullScan ? "Full scan" : "Quick scan"));
                    lastProgress.Restart();
                }
            }
        }

        timer.Stop();
        progress?.Report(new ScanProgress(scanned, "", "Completed"));
        return new ScanResult(scanned, findings.Count, findings.Count(x => x.IsProtected), timer.ElapsedMilliseconds,
            findings.OrderByDescending(x => x.Score).ThenBy(x => x.FileName).ToList());
    }

    public bool IsProtectedPath(string path, AppConfig config)
    {
        var full = Path.GetFullPath(path).TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar) + Path.DirectorySeparatorChar;
        foreach (var folder in config.ProtectedGameFolders)
        {
            try
            {
                var protectedFull = Path.GetFullPath(folder).TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar) + Path.DirectorySeparatorChar;
                if (full.StartsWith(protectedFull, StringComparison.OrdinalIgnoreCase)) return true;
            }
            catch { }
        }
        var normalized = full.Replace('/', '\\');
        return GameMarkers.Any(m => normalized.Contains(m, StringComparison.OrdinalIgnoreCase));
    }

    private async Task<ScanFinding?> AnalyzeAsync(FileInfo info, HashSet<string> hashes, AppConfig config, CancellationToken ct)
    {
        var path = info.FullName;
        var ext = info.Extension;
        var isProtected = IsProtectedPath(path, config);
        await using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete, 64 * 1024, true);
        using var sha = SHA256.Create();
        var hashBytes = await sha.ComputeHashAsync(stream, ct);
        var hash = Convert.ToHexString(hashBytes);
        stream.Position = 0;
        var sampleLength = (int)Math.Min(stream.Length, 1024 * 1024);
        var sample = new byte[sampleLength];
        var read = await stream.ReadAsync(sample.AsMemory(0, sample.Length), ct);
        var content = Encoding.Latin1.GetString(sample, 0, read);

        int score = 0;
        var reasons = new List<string>();
        string severity = "Review";
        if (hashes.Contains(hash)) { score = 100; severity = "Critical"; reasons.Add("SHA-256 matches a local threat indicator"); }
        if (content.Contains(Eicar, StringComparison.Ordinal)) { score = 100; severity = "Critical"; reasons.Add("EICAR antivirus test signature"); }

        var fileName = info.Name;
        var extensionParts = fileName.Split('.');
        if (IsExecutable(ext) && extensionParts.Length >= 3 && new[] { ".pdf", ".doc", ".docx", ".jpg", ".png", ".txt", ".xlsx" }
            .Contains("." + extensionParts[^2], StringComparer.OrdinalIgnoreCase))
        { score += 35; reasons.Add("Double extension can disguise an executable"); }

        if (IsScript(ext))
        {
            var suspiciousTokens = new[] { "FromBase64String", "-EncodedCommand", "DownloadString(", "Invoke-Expression", "IEX(", "Reflection.Assembly" };
            var matches = suspiciousTokens.Where(t => content.Contains(t, StringComparison.OrdinalIgnoreCase)).ToList();
            if (matches.Count > 0) { score += Math.Min(45, matches.Count * 20); reasons.Add("Script contains suspicious execution or download patterns: " + string.Join(", ", matches)); }
        }

        bool hasSignature = IsExecutable(ext) && HasEmbeddedSignature(path);
        if (!hasSignature && IsRiskyLocation(path) && IsExecutable(ext))
        { score += 25; reasons.Add("Unsigned executable located in a commonly abused writable folder"); }

        if (IsExecutable(ext) && sampleLength >= 4096 && EstimateEntropy(sample.AsSpan(0, read)) > 7.65 && !hasSignature)
        { score += 20; reasons.Add("High-entropy unsigned executable sample (packed/encrypted files can also trigger this)"); }

        if (score == 100 && severity != "Critical") severity = "High";
        else if (score >= 65) severity = "High";
        else if (score >= 35) severity = "Review";
        else return null;

        // A game directory is displayed as read-only; it can never be sent to quarantine.
        if (isProtected) reasons.Add("Protected game folder: scan-only, quarantine is disabled");

        return new ScanFinding(Guid.NewGuid().ToString("N"), fileName, path, hash, severity, Math.Min(score, 100),
            string.Join("; ", reasons.Distinct()), isProtected, info.LastWriteTimeUtc.ToString("O"), info.Length);
    }

    private HashSet<string> LoadHashes()
    {
        var result = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var path in new[] { Path.Combine(AppContext.BaseDirectory, "threat-rules.json"), Path.Combine(store.Root, "threat-rules.json") })
        {
            try
            {
                using var doc = JsonDocument.Parse(File.ReadAllText(path));
                if (!doc.RootElement.TryGetProperty("sha256", out var values) || values.ValueKind != JsonValueKind.Array) continue;
                foreach (var value in values.EnumerateArray())
                {
                    var hash = value.GetString()?.Trim().ToUpperInvariant() ?? "";
                    if (hash.Length == 64 && hash.All(Uri.IsHexDigit)) result.Add(hash);
                }
            }
            catch { }
        }
        return result;
    }

    public int GetLocalRuleCount()
    {
        try
        {
            var path = Path.Combine(store.Root, "threat-rules.json");
            if (!File.Exists(path)) return 0;
            using var doc = JsonDocument.Parse(File.ReadAllText(path));
            return doc.RootElement.GetProperty("sha256").GetArrayLength();
        }
        catch { return 0; }
    }

    public int ImportRules(string sourcePath)
    {
        using var doc = JsonDocument.Parse(File.ReadAllText(sourcePath));
        if (!doc.RootElement.TryGetProperty("sha256", out var values) || values.ValueKind != JsonValueKind.Array)
            throw new InvalidDataException("فایل باید یک آرایهٔ sha256 داشته باشد.");
        var incoming = values.EnumerateArray().Select(x => x.GetString()?.Trim().ToUpperInvariant() ?? "")
            .Where(x => x.Length == 64 && x.All(Uri.IsHexDigit)).ToHashSet(StringComparer.OrdinalIgnoreCase);
        if (incoming.Count == 0) throw new InvalidDataException("هیچ هش SHA-256 معتبر در فایل پیدا نشد.");
        var merged = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var target = Path.Combine(store.Root, "threat-rules.json");
        if (File.Exists(target))
        {
            try
            {
                using var old = JsonDocument.Parse(File.ReadAllText(target));
                if (old.RootElement.TryGetProperty("sha256", out var previous) && previous.ValueKind == JsonValueKind.Array)
                    foreach (var item in previous.EnumerateArray()) { var h = item.GetString() ?? ""; if (h.Length == 64 && h.All(Uri.IsHexDigit)) merged.Add(h); }
            }
            catch { }
        }
        foreach (var hash in incoming) merged.Add(hash);
        var payload = new { format = "WinGlass-Local-SHA256-v1", importedUtc = DateTime.UtcNow, sha256 = merged.OrderBy(x => x).ToArray(), note = "Imported locally. Verify feed provenance before use." };
        File.WriteAllText(target, JsonSerializer.Serialize(payload, new JsonSerializerOptions { WriteIndented = true }));
        return incoming.Count;
    }

    private static List<string> GetQuickLocations()
    {
        var locations = new[]
        {
            Environment.GetFolderPath(Environment.SpecialFolder.UserProfile) + "\\Downloads",
            Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),
            Path.GetTempPath(),
            Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData) + "\\Microsoft\\Windows\\Start Menu\\Programs\\Startup",
            Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData) + "\\Microsoft\\Windows\\Start Menu\\Programs\\StartUp"
        };
        return locations.Where(Directory.Exists).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
    }

    private static bool IsAlwaysSkipped(string path)
    {
        var p = path.Replace('/', '\\');
        string[] denied = { "\\System Volume Information\\", "\\$Recycle.Bin\\", "\\Windows\\WinSxS\\", "\\Windows\\Installer\\", "\\Windows\\assembly\\", "\\Windows\\SoftwareDistribution\\Datastore\\" };
        return denied.Any(x => p.Contains(x, StringComparison.OrdinalIgnoreCase));
    }

    private static IEnumerable<string> EnumerateFilesSafe(string root, bool recursive)
    {
        var pending = new Stack<string>();
        pending.Push(root);
        while (pending.Count > 0)
        {
            var current = pending.Pop();
            if (IsAlwaysSkipped(current + Path.DirectorySeparatorChar)) continue;
            IEnumerable<string> files;
            try
            {
                files = Directory.EnumerateFiles(current, "*", new EnumerationOptions
                { RecurseSubdirectories = false, IgnoreInaccessible = true, ReturnSpecialDirectories = false, AttributesToSkip = FileAttributes.ReparsePoint });
            }
            catch { continue; }
            foreach (var file in files) yield return file;
            if (!recursive) continue;
            IEnumerable<string> directories;
            try
            {
                directories = Directory.EnumerateDirectories(current, "*", new EnumerationOptions
                { RecurseSubdirectories = false, IgnoreInaccessible = true, ReturnSpecialDirectories = false, AttributesToSkip = FileAttributes.ReparsePoint });
            }
            catch { continue; }
            foreach (var directory in directories)
                if (!IsAlwaysSkipped(directory + Path.DirectorySeparatorChar)) pending.Push(directory);
        }
    }

    private static bool IsScript(string ext) => new[] { ".bat", ".cmd", ".ps1", ".vbs", ".vbe", ".js", ".jse", ".hta", ".reg" }.Contains(ext, StringComparer.OrdinalIgnoreCase);
    private static bool IsExecutable(string ext) => new[] { ".exe", ".dll", ".sys", ".scr", ".com", ".msi", ".msix" }.Contains(ext, StringComparer.OrdinalIgnoreCase);
    private static bool IsRiskyLocation(string path) => new[] { "\\AppData\\Local\\Temp\\", "\\AppData\\Roaming\\", "\\Downloads\\", "\\Temp\\" }
        .Any(x => path.Contains(x, StringComparison.OrdinalIgnoreCase));

    private static bool HasEmbeddedSignature(string path)
    {
        try { using var cert = X509Certificate.CreateFromSignedFile(path); return cert is not null; }
        catch { return false; }
    }

    private static double EstimateEntropy(ReadOnlySpan<byte> bytes)
    {
        if (bytes.Length == 0) return 0;
        Span<int> counts = stackalloc int[256];
        foreach (var b in bytes) counts[b]++;
        double entropy = 0;
        foreach (var count in counts)
        {
            if (count == 0) continue;
            var p = (double)count / bytes.Length;
            entropy -= p * Math.Log2(p);
        }
        return entropy;
    }
}
