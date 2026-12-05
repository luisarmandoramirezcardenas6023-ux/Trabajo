param(
    [int]$Port = 8000,
    [int]$DebounceSeconds = 5,
    [string]$Branch = "main"
)

$RepoPath = $PSScriptRoot
Set-Location $RepoPath

function Sync-ToGitHub {
    param([string]$Reason = "cambio local")

    $status = git status --porcelain
    if (-not $status) {
        return
    }

    $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    Write-Host "[$timestamp] Cambios detectados. Sincronizando con GitHub..." -ForegroundColor Cyan

    git add -A
    git commit -m "Auto-sync: $timestamp ($Reason)" | Out-Null
    if ($LASTEXITCODE -eq 0) {
        git push origin $Branch
        if ($LASTEXITCODE -eq 0) {
            Write-Host "[$timestamp] Sincronizado correctamente con origin/$Branch." -ForegroundColor Green
        } else {
            Write-Host "[$timestamp] Error al hacer push a GitHub. Verifica tu conexion o credenciales." -ForegroundColor Red
        }
    }
}

# 1. Iniciar servidor local en segundo plano
$serverProcess = Start-Process -FilePath "python" `
    -ArgumentList "-m", "http.server", "$Port" `
    -WorkingDirectory $RepoPath `
    -PassThru `
    -NoNewWindow

Start-Sleep -Seconds 1

# 2. Abrir la pagina automaticamente en el navegador
$url = "http://localhost:$Port"
Start-Process $url

Write-Host "====================================================" -ForegroundColor Cyan
Write-Host " Entorno iniciado:" -ForegroundColor Green
Write-Host "  - Pagina abierta en: $url"
Write-Host "  - Auto-Sync GitHub:  ACTIVO (rama $Branch)"
Write-Host "  - Presiona Ctrl+C para detener todo."
Write-Host "====================================================" -ForegroundColor Cyan

# Sincronizar cambios pendientes al iniciar
Sync-ToGitHub -Reason "inicio"

# 3. Vigilar cambios y sincronizar automaticamente con GitHub
$watcher = New-Object System.IO.FileSystemWatcher
$watcher.Path = $RepoPath
$watcher.IncludeSubdirectories = $true
$watcher.EnableRaisingEvents = $true
$watcher.NotifyFilter = [System.IO.NotifyFilters]'FileName, LastWrite, DirectoryName'

$script:pendingSync = $false
$script:lastChange = Get-Date

$action = {
    $path = $Event.SourceEventArgs.FullPath
    if ($path -match "\\\.git(\\|$)" -or $path -match "\.tmp$" -or $path -match "~") {
        return
    }
    $script:pendingSync = $true
    $script:lastChange = Get-Date
}

$handlers = @(
    Register-ObjectEvent $watcher "Changed" -Action $action
    Register-ObjectEvent $watcher "Created" -Action $action
    Register-ObjectEvent $watcher "Deleted" -Action $action
    Register-ObjectEvent $watcher "Renamed" -Action $action
)

try {
    while ($true) {
        Start-Sleep -Seconds 1
        if ($script:pendingSync) {
            $elapsed = ((Get-Date) - $script:lastChange).TotalSeconds
            if ($elapsed -ge $DebounceSeconds) {
                $script:pendingSync = $false
                Sync-ToGitHub -Reason "cambio local"
            }
        }
    }
} finally {
    foreach ($h in $handlers) {
        Unregister-Event -SourceIdentifier $h.Name -ErrorAction SilentlyContinue
    }
    $watcher.Dispose()
    if ($serverProcess -and -not $serverProcess.HasExited) {
        Stop-Process -Id $serverProcess.Id -Force -ErrorAction SilentlyContinue
    }
    Write-Host "Servidor y Auto-Sync detenidos." -ForegroundColor Yellow
}
