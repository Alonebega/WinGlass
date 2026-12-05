using System.Text.Json;

namespace WinGlass.Models;

public sealed record DriveInfoItem(string Name, string Label, string Format, long TotalBytes, long FreeBytes)
{
    public long UsedBytes => Math.Max(0, TotalBytes - FreeBytes);
    public double UsedPercent => TotalBytes <= 0 ? 0 : Math.Round(UsedBytes * 100d / TotalBytes, 1);
}

public sealed record SystemSnapshot(
    string ComputerName,
    string WindowsEdition,
    string WindowsVersion,
    string BuildNumber,
    string Cpu,
    string Gpu,
    string Memory,
    bool IsAdministrator,
    IReadOnlyList<DriveInfoItem> Drives,
    IReadOnlyList<DriverItem> GraphicsDrivers);

public sealed record DriverItem(string DeviceName, string Manufacturer, string DriverVersion, string DriverDate, string InfName, string DeviceClass = "");

public sealed record ScanFinding(
    string Id,
    string FileName,
    string Path,
    string Sha256,
    string Severity,
    int Score,
    string Reason,
    bool IsProtected,
    string ModifiedUtc,
    long SizeBytes);

public sealed record ScanResult(int FilesScanned, int Findings, int ProtectedFindings, long ElapsedMs, IReadOnlyList<ScanFinding> Items);
public sealed record ScanProgress(int FilesScanned, string CurrentPath, string Phase);

public sealed record CleanupItem(string Id, string Title, string Path, long Bytes, int FileCount, bool SelectedByDefault, string Safety);
public sealed record CleanupResult(long BytesFreed, int FilesDeleted, int FilesSkipped, IReadOnlyList<string> Notes);

public sealed record GameFileItem(string Name, string Path, string Product, string Version, string Vendor, string Sha256, bool Signed, string Category, long SizeBytes);
public sealed record GameInspection(string Folder, IReadOnlyList<GameFileItem> Files, IReadOnlyList<string> Notes);

public sealed record InstalledAppUpdate(string Name, string Id, string Version, string AvailableVersion, string Source);
public sealed record QuarantineItem(string Id, string OriginalPath, string StoredPath, string Sha256, DateTime QuarantinedAtUtc);

public sealed record CommandRequest(string Id, string Action, JsonElement Payload);
