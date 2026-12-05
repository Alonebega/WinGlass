using System.Diagnostics;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using WinGlass.Models;

namespace WinGlass.Services;

public sealed class GameInspectorService
{
    private static readonly string[] InterestingNames =
    {
        "nvngx_dlss", "nvngx_dlssg", "nvngx_dlssd", "ffx_fsr", "ffx_fsr3", "libxess", "xess", "sl.interposer",
        "vcruntime", "msvcp", "d3dcompiler", "dxcompiler", "reshade", "dxgi.dll", "d3d12.dll"
    };

    public async Task<GameInspection> InspectAsync(string folder, AppConfig config, CancellationToken ct = default)
    {
        if (!Directory.Exists(folder)) throw new DirectoryNotFoundException("پوشهٔ بازی پیدا نشد.");
        if (!config.ProtectedGameFolders.Any(p => Path.GetFullPath(folder).StartsWith(Path.GetFullPath(p).TrimEnd('\\') + "\\", StringComparison.OrdinalIgnoreCase)
            || Path.GetFullPath(folder).Equals(Path.GetFullPath(p), StringComparison.OrdinalIgnoreCase)))
        {
            config.ProtectedGameFolders.Add(Path.GetFullPath(folder));
        }
        var files = new List<GameFileItem>();
        var notes = new List<string>
        {
            "این پوشه به‌عنوان مسیر بازی محافظت شد. WinGlass هیچ فایلی را در آن قرنطینه یا حذف نمی‌کند.",
            "نسخهٔ DLLهای upscaling به نسخه و پچ همان بازی وابسته است؛ جایگزینی خودکار بدون تطبیق ناشر انجام نمی‌شود."
        };
        foreach (var path in Directory.EnumerateFiles(folder, "*", new EnumerationOptions
        { RecurseSubdirectories = true, IgnoreInaccessible = true, AttributesToSkip = FileAttributes.ReparsePoint }))
        {
            ct.ThrowIfCancellationRequested();
            var name = Path.GetFileName(path);
            if (!InterestingNames.Any(token => name.Contains(token, StringComparison.OrdinalIgnoreCase))) continue;
            try
            {
                var fi = new FileInfo(path);
                string product = "", version = "Unknown", vendor = "";
                try
                {
                    var vi = FileVersionInfo.GetVersionInfo(path);
                    product = vi.ProductName ?? "";
                    version = vi.FileVersion ?? vi.ProductVersion ?? "Unknown";
                    vendor = vi.CompanyName ?? "";
                }
                catch { }
                bool signed;
                try { using var cert = X509Certificate.CreateFromSignedFile(path); signed = cert is not null; }
                catch { signed = false; }
                await using var stream = File.OpenRead(path);
                var hash = Convert.ToHexString(await SHA256.HashDataAsync(stream, ct));
                var category = name.Contains("dlss", StringComparison.OrdinalIgnoreCase) || name.Contains("nvngx", StringComparison.OrdinalIgnoreCase) ? "NVIDIA DLSS"
                    : name.Contains("fsr", StringComparison.OrdinalIgnoreCase) ? "AMD FSR"
                    : name.Contains("xess", StringComparison.OrdinalIgnoreCase) ? "Intel XeSS"
                    : name.Contains("vcruntime", StringComparison.OrdinalIgnoreCase) || name.Contains("msvcp", StringComparison.OrdinalIgnoreCase) ? "Visual C++ Runtime"
                    : "Graphics / Runtime component";
                files.Add(new GameFileItem(name, path, product, version, vendor, hash, signed, category, fi.Length));
            }
            catch { }
        }
        notes.Add($"تعداد فایل‌های مرتبط پیدا شده: {files.Count}");
        return new GameInspection(folder, files.OrderBy(f => f.Category).ThenBy(f => f.Name).ToList(), notes);
    }
}
