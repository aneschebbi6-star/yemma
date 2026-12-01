$ErrorActionPreference = 'Stop'

function Get-DockerEngineStatus {
    $previousPreference = $ErrorActionPreference
    try {
        $ErrorActionPreference = 'Continue'
        $output = & $dockerPath info --format '{{.ServerVersion}}' 2>&1
        $exitCode = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $previousPreference
    }

    return [pscustomobject]@{
        Output = $output
        ExitCode = $exitCode
    }
}

$dockerCommand = Get-Command docker.exe -ErrorAction SilentlyContinue
$dockerPath = if ($dockerCommand) { $dockerCommand.Source } else { $null }

if (-not $dockerPath) {
    $dockerCandidates = @(
        (Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\resources\bin\docker.exe'),
        (Join-Path $env:ProgramFiles 'Docker\Docker\resources\bin\docker.exe')
    )
    $dockerPath = $dockerCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
}

if (-not $dockerPath) {
    throw 'Docker CLI introuvable. Installez Docker Desktop, ouvrez-le, puis relancez .\start.ps1.'
}

$dockerDirectory = Split-Path -Parent $dockerPath
if (($env:PATH -split ';') -notcontains $dockerDirectory) {
    $env:PATH = "$dockerDirectory;$env:PATH"
}

$desktopCandidates = @(
    (Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\Docker Desktop.exe'),
    (Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe')
)
$desktopPath = $desktopCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1

$dockerEngine = Get-DockerEngineStatus
$dockerInfoOutput = $dockerEngine.Output
if ($dockerEngine.ExitCode -ne 0) {
    $projectDriveName = [System.IO.Path]::GetPathRoot($PSScriptRoot).Substring(0, 1)
    $projectDrive = Get-PSDrive -Name $projectDriveName -ErrorAction SilentlyContinue
    if ($projectDrive -and $projectDrive.Free -lt 10GB) {
        $freeSpaceGb = [math]::Round($projectDrive.Free / 1GB, 1)
        throw "Docker ne peut pas demarrer : le disque $projectDriveName`: dispose de seulement $freeSpaceGb Go libres. Liberez au moins 10 Go, redemarrez Docker Desktop, puis relancez .\start.ps1. Les donnees Docker ne sont pas supprimees."
    }

    if (-not $desktopPath) {
        throw 'Docker Desktop est installe, mais son moteur ne repond pas. Ouvrez Docker Desktop et relancez .\start.ps1.'
    }

    $desktopProcess = Get-Process -Name 'Docker Desktop' -ErrorAction SilentlyContinue
    if (-not $desktopProcess) {
        Write-Host 'Demarrage de Docker Desktop...'
        Start-Process -FilePath $desktopPath
    }

    $engineReady = $false
    for ($attempt = 0; $attempt -lt 60; $attempt++) {
        Start-Sleep -Seconds 2
        $dockerEngine = Get-DockerEngineStatus
        $dockerInfoOutput = $dockerEngine.Output
        if ($dockerEngine.ExitCode -eq 0) {
            $engineReady = $true
            break
        }
    }

    if (-not $engineReady) {
        Write-Host 'Derniere erreur Docker :' -ForegroundColor Yellow
        $dockerInfoOutput | ForEach-Object { Write-Host $_ }
        throw 'Le moteur Docker ne repond pas apres 2 minutes. Verifiez les journaux Docker Desktop et WSL, puis relancez .\start.ps1.'
    }
}

Push-Location $PSScriptRoot
try {
    & $dockerPath compose up --build
    if ($LASTEXITCODE -ne 0) {
        $composeExitCode = $LASTEXITCODE
        Write-Host "Docker Compose s'est arrete avec le code $composeExitCode. L'erreur ci-dessus indique la cause." -ForegroundColor Red
        exit $composeExitCode
    }
}
finally {
    Pop-Location
}
