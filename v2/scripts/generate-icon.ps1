$ErrorActionPreference = "Stop"

$iconDirectory = Join-Path $PSScriptRoot "..\src-tauri\icons"
New-Item -ItemType Directory -Force -Path $iconDirectory | Out-Null
Add-Type -AssemblyName System.Drawing

$bitmap = [System.Drawing.Bitmap]::new(256, 256)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$graphics.Clear([System.Drawing.Color]::FromArgb(10, 20, 25))

$background = [System.Drawing.Drawing2D.LinearGradientBrush]::new(
    [System.Drawing.Rectangle]::new(0, 0, 256, 256),
    [System.Drawing.Color]::FromArgb(25, 82, 72),
    [System.Drawing.Color]::FromArgb(8, 24, 30),
    45
)
$graphics.FillRectangle($background, 0, 0, 256, 256)

$accent = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(170, 245, 220))
$font = [System.Drawing.Font]::new("Segoe UI", 132, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$format = [System.Drawing.StringFormat]::new()
$format.Alignment = [System.Drawing.StringAlignment]::Center
$format.LineAlignment = [System.Drawing.StringAlignment]::Center
$bounds = [System.Drawing.RectangleF]::new(0, 0, 256, 256)
$graphics.DrawString("W", $font, $accent, $bounds, $format)

$handle = $bitmap.GetHicon()
$icon = [System.Drawing.Icon]::FromHandle($handle)
$iconPath = Join-Path $iconDirectory "icon.ico"
$stream = [System.IO.File]::Create($iconPath)
try {
    $icon.Save($stream)
}
finally {
    $stream.Dispose()
    $icon.Dispose()
    $font.Dispose()
    $accent.Dispose()
    $background.Dispose()
    $format.Dispose()
    $graphics.Dispose()
    $bitmap.Dispose()
}

if (-not (Test-Path $iconPath) -or (Get-Item $iconPath).Length -lt 100) {
    throw "WinGlass icon generation failed."
}
Write-Host "Generated $iconPath"
