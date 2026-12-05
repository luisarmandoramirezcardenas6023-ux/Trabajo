param(
    [int]$Port = 8000,
    [int]$DebounceSeconds = 5,
    [int]$CheckGitHubSeconds = 15,
    [string]$Branch = "main"
)

$RepoPath = $PSScriptRoot
Set-Location $RepoPath

$script:isSyncing = $false

function Sync-ToGitHub {
    param([string]$Reason = "cambio local")

    if ($script:isSyncing) { return }
    $status = git status --porcelain
    if (-not $status) {
        return
    }

    $script:isSyncing = $true
    try {
        $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
        $archivos = ($status | ForEach-Object { $_.Trim() }) -join ", "
        Write-Host "[$timestamp] Cambios locales detectados. Sincronizando con GitHub..." -ForegroundColor Cyan

        git add -A
        git commit -m "Auto-sync: $timestamp ($Reason)" | Out-Null
        if ($LASTEXITCODE -eq 0) {
            git push origin $Branch | Out-Null
            if ($LASTEXITCODE -eq 0) {
                Write-Host ""
                Write-Host "====================================================" -ForegroundColor Green
                Write-Host " CAMBIOS REALIZADOS Y SUBIDOS A GITHUB ($timestamp)" -ForegroundColor Green
                Write-Host " Archivos: $archivos" -ForegroundColor White
                Write-Host "====================================================" -ForegroundColor Green
                Write-Host ""
            } else {
                Write-Host "[$timestamp] Error al hacer push a GitHub. Verifica tu conexion o credenciales." -ForegroundColor Red
            }
        }
    } finally {
        $script:isSyncing = $false
    }
}

function Sync-FromGitHub {
    if ($script:isSyncing) { return }
    # Evitar pull si hay cambios locales sin guardar
    $localStatus = git status --porcelain
    if ($localStatus) { return }

    $script:isSyncing = $true
    try {
        git fetch origin $Branch 2>$null
        if ($LASTEXITCODE -ne 0) { return }

        $behindCount = [int](git rev-list "HEAD..origin/$Branch" --count 2>$null)
        if ($behindCount -gt 0) {
            $commits = git log "HEAD..origin/$Branch" --oneline
            git pull --rebase origin $Branch | Out-Null
            if ($LASTEXITCODE -eq 0) {
                $timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
                Write-Host ""
                Write-Host "====================================================" -ForegroundColor Magenta
                Write-Host " CAMBIOS REALIZADOS EN GITHUB ($timestamp)" -ForegroundColor Magenta
                Write-Host " Se detectaron y descargaron $behindCount cambio(s) desde GitHub:" -ForegroundColor White
                foreach ($c in $commits) {
                    Write-Host "  - $c" -ForegroundColor Yellow
                }
                Write-Host "====================================================" -ForegroundColor Magenta
                Write-Host ""
            }
        }
    } finally {
        $script:isSyncing = $false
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
Write-Host "  - Pagina abierta en:   $url"
Write-Host "  - Auto-Sync GitHub:    ACTIVO (rama $Branch)"
Write-Host "  - Revision en GitHub:  cada $CheckGitHubSeconds segundos"
Write-Host "  - Presiona Ctrl+C para detener todo."
Write-Host "====================================================" -ForegroundColor Cyan

# Sincronizar cambios pendientes al iniciar
Sync-ToGitHub -Reason "inicio"

# 3. Vigilar cambios locales y cambios en GitHub
$watcher = New-Object System.IO.FileSystemWatcher
$watcher.Path = $RepoPath
$watcher.IncludeSubdirectories = $true
$watcher.EnableRaisingEvents = $true
$watcher.NotifyFilter = [System.IO.NotifyFilters]'FileName, LastWrite, DirectoryName'

$script:pendingSync = $false
$script:lastChange = Get-Date
$lastRemoteCheck = Get-Date

$action = {
    if ($script:isSyncing) { return }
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

        # Subir cambios locales
        if ($script:pendingSync) {
            $elapsed = ((Get-Date) - $script:lastChange).TotalSeconds
            if ($elapsed -ge $DebounceSeconds) {
                $script:pendingSync = $false
                Sync-ToGitHub -Reason "cambio local"
            }
        }

        # Revisar si hubo cambios directamente en GitHub
        if (((Get-Date) - $lastRemoteCheck).TotalSeconds -ge $CheckGitHubSeconds) {
            $lastRemoteCheck = Get-Date
            Sync-FromGitHub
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
