$ErrorActionPreference = 'Stop'
$project = Join-Path $PSScriptRoot 'src\WinGlass.App\WinGlass.App.csproj'
$output = Join-Path $PSScriptRoot 'artifacts\win-x64'
$archive = Join-Path $PSScriptRoot 'artifacts\WinGlass-win-x64.zip'

$dotnet = Get-Command dotnet -ErrorAction SilentlyContinue
if (-not $dotnet) {
    throw '.NET 10 SDK is not installed. Install the .NET 10 SDK, then run this script again.'
}

Write-Host 'Restoring packages for win-x64...' -ForegroundColor Cyan
dotnet restore $project -r win-x64
if ($LASTEXITCODE -ne 0) { throw 'dotnet restore failed.' }

Write-Host 'Publishing self-contained WinGlass (Release / x64)...' -ForegroundColor Cyan
dotnet publish $project -c Release -r win-x64 --self-contained true -p:Platform=x64 -o $output --no-restore
if ($LASTEXITCODE -ne 0) { throw 'dotnet publish failed.' }

$exe = Join-Path $output 'WinGlass.exe'
if (-not (Test-Path $exe)) { throw 'Published WinGlass.exe was not found.' }

Write-Host 'Creating distribution ZIP...' -ForegroundColor Cyan
if (Test-Path $archive) { Remove-Item $archive -Force }
Compress-Archive -Path (Join-Path $output '*') -DestinationPath $archive -Force

Write-Host "EXE: $exe" -ForegroundColor Green
Write-Host "ZIP: $archive" -ForegroundColor Green
Write-Host 'Note: Microsoft Edge WebView2 Evergreen Runtime is required on the target PC.' -ForegroundColor Yellow
