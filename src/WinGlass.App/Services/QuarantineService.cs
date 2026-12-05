using System.Security.Cryptography;
using WinGlass.Models;

namespace WinGlass.Services;

public sealed class QuarantineService(AppDataStore store, SecurityScanner scanner)
{
    public List<QuarantineItem> List() => store.LoadQuarantine();

    public async Task<QuarantineItem> QuarantineAsync(ScanFinding finding, AppConfig config)
    {
        if (finding.IsProtected || scanner.IsProtectedPath(finding.Path, config))
            throw new InvalidOperationException("این مسیر در فهرست پوشه‌های بازیِ محافظت‌شده است؛ قرنطینه مسدود شد.");
        if (!File.Exists(finding.Path)) throw new FileNotFoundException("فایل دیگر در مسیر اصلی وجود ندارد.");
        var currentHash = await HashFileAsync(finding.Path);
        if (!currentHash.Equals(finding.Sha256, StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("هش فایل از زمان اسکن تغییر کرده است؛ دوباره اسکن کنید.");

        var id = Guid.NewGuid().ToString("N");
        var stored = Path.Combine(store.QuarantineDirectory, id + Path.GetExtension(finding.Path) + ".qtn");
        File.Copy(finding.Path, stored, overwrite: false);
        var copiedHash = await HashFileAsync(stored);
        if (!copiedHash.Equals(currentHash, StringComparison.OrdinalIgnoreCase))
        {
            File.Delete(stored);
            throw new IOException("کپی قرنطینه با فایل اصلی مطابقت نداشت؛ فایل اصلی دست‌نخورده ماند.");
        }
        var item = new QuarantineItem(id, finding.Path, stored, currentHash, DateTime.UtcNow);
        var manifest = store.LoadQuarantine();
        manifest.Add(item);
        try
        {
            store.SaveQuarantine(manifest);
        }
        catch
        {
            if (File.Exists(stored)) File.Delete(stored);
            throw;
        }
        try
        {
            File.Delete(finding.Path);
        }
        catch
        {
            manifest.RemoveAll(x => x.Id == id);
            store.SaveQuarantine(manifest);
            if (File.Exists(stored)) File.Delete(stored);
            throw;
        }
        return item;
    }

    public async Task RestoreAsync(string id)
    {
        var items = store.LoadQuarantine();
        var item = items.FirstOrDefault(x => x.Id == id) ?? throw new InvalidOperationException("Quarantine item not found.");
        if (!File.Exists(item.StoredPath)) throw new FileNotFoundException("فایل قرنطینه پیدا نشد.");
        var directory = Path.GetDirectoryName(item.OriginalPath);
        if (string.IsNullOrWhiteSpace(directory)) throw new InvalidOperationException("مسیر اصلی نامعتبر است.");
        Directory.CreateDirectory(directory);
        var target = item.OriginalPath;
        if (File.Exists(target)) target += ".restored-" + DateTime.Now.ToString("yyyyMMdd-HHmmss");
        var hash = await HashFileAsync(item.StoredPath);
        if (!hash.Equals(item.Sha256, StringComparison.OrdinalIgnoreCase)) throw new InvalidOperationException("هش فایل قرنطینه با فهرست ثبت‌شده مطابقت ندارد.");
        File.Copy(item.StoredPath, target, overwrite: false);
        var restoredHash = await HashFileAsync(target);
        if (!restoredHash.Equals(item.Sha256, StringComparison.OrdinalIgnoreCase))
        {
            File.Delete(target);
            throw new IOException("Restored copy did not match the quarantined file.");
        }
        // Commit the manifest first. If the manifest write fails, the quarantined copy remains intact.
        items.Remove(item);
        try
        {
            store.SaveQuarantine(items);
        }
        catch
        {
            if (File.Exists(target)) File.Delete(target);
            throw;
        }
        // A failed cleanup here leaves only a harmless orphaned quarantine copy, not a lost restore entry.
        try { File.Delete(item.StoredPath); } catch { }
    }

    public void DeletePermanently(string id)
    {
        var items = store.LoadQuarantine();
        var item = items.FirstOrDefault(x => x.Id == id) ?? throw new InvalidOperationException("Quarantine item not found.");
        // Remove the manifest entry first; if writing it fails, the quarantine file stays recoverable.
        items.Remove(item);
        store.SaveQuarantine(items);
        // If final deletion fails, an unindexed file remains in the private quarantine folder.
        if (File.Exists(item.StoredPath)) File.Delete(item.StoredPath);
    }

    private static async Task<string> HashFileAsync(string path)
    {
        await using var s = File.OpenRead(path);
        var hash = await SHA256.HashDataAsync(s);
        return Convert.ToHexString(hash);
    }
}
