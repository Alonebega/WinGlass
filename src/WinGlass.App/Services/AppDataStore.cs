using System.Text.Json;

namespace WinGlass.Services;

public sealed class AppDataStore
{
    private static readonly JsonSerializerOptions JsonOptions = new() { WriteIndented = true };
    public string Root { get; } = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "WinGlass");
    public string QuarantineDirectory => Path.Combine(Root, "Quarantine");
    public string BackupsDirectory => Path.Combine(Root, "Backups");
    public string ConfigPath => Path.Combine(Root, "config.json");
    public string QuarantineManifestPath => Path.Combine(Root, "quarantine.json");

    public AppDataStore()
    {
        Directory.CreateDirectory(Root);
        Directory.CreateDirectory(QuarantineDirectory);
        Directory.CreateDirectory(BackupsDirectory);
    }

    public AppConfig LoadConfig()
    {
        try
        {
            if (File.Exists(ConfigPath))
                return JsonSerializer.Deserialize<AppConfig>(File.ReadAllText(ConfigPath)) ?? new AppConfig();
        }
        catch { }
        return new AppConfig();
    }

    public void SaveConfig(AppConfig config) => AtomicWrite(ConfigPath, JsonSerializer.Serialize(config, JsonOptions));

    public List<Models.QuarantineItem> LoadQuarantine()
    {
        try
        {
            if (File.Exists(QuarantineManifestPath))
                return JsonSerializer.Deserialize<List<Models.QuarantineItem>>(File.ReadAllText(QuarantineManifestPath)) ?? [];
        }
        catch { }
        return [];
    }

    public void SaveQuarantine(List<Models.QuarantineItem> items) =>
        AtomicWrite(QuarantineManifestPath, JsonSerializer.Serialize(items, JsonOptions));

    private static void AtomicWrite(string destination, string contents)
    {
        var temporary = destination + ".tmp-" + Guid.NewGuid().ToString("N");
        File.WriteAllText(temporary, contents);
        try
        {
            File.Move(temporary, destination, overwrite: true);
        }
        finally
        {
            if (File.Exists(temporary)) File.Delete(temporary);
        }
    }
}

public sealed class AppConfig
{
    public string Language { get; set; } = "fa";
    public List<string> ProtectedGameFolders { get; set; } = [];
    public bool ScanGameFoldersReadOnly { get; set; } = true;
}
