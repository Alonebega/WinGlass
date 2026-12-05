$ErrorActionPreference = 'Stop'
$project = Join-Path $PSScriptRoot 'src\WinGlass.App\WinGlass.App.csproj'
dotnet run --project $project -c Debug
if ($LASTEXITCODE -ne 0) { throw 'WinGlass failed to start.' }
