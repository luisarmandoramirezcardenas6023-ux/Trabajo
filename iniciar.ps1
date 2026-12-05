param(
    [int]$Port = 8000,
    [int]$DebounceSeconds = 3,
    [int]$CheckGitHubSeconds = 15,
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
    $archivos = ($status | ForEach-Object { $_.Trim() }) -join ", "
    Write-Host "[$timestamp] Cambios locales detectados. Subiendo a GitHub..." -ForegroundColor Cyan

    git add -A
    git commit -m "Auto-sync: $timestamp ($Reason)" | Out-Null
    if ($LASTEXITCODE -eq 0) {
        git push origin $Branch | Out-Null
        if ($LASTEXITCODE -eq 0) {
            Write-Host ""
            Write-Host "====================================================" -ForegroundColor Green
            Write-Host " CAMBIOS REALIZADOS Y SUBIDOS A GITHUB ($timestamp)" -ForegroundColor Green
            Write-Host " Archivos: $archivos" -ForegroundColor White
            Write-Host " GitHub Pages se actualizara en ~30-60 segundos." -ForegroundColor Gray
            Write-Host "====================================================" -ForegroundColor Green
            Write-Host ""
        } else {
            Write-Host "[$timestamp] Error al hacer push a GitHub. Verifica tu conexion o credenciales." -ForegroundColor Red
        }
    }
}

function Sync-FromGitHub {
    $localStatus = git status --porcelain
    if ($localStatus) { return }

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
Write-Host "  - Auto-Sync local:     ACTIVO (cada $DebounceSeconds s al guardar)"
Write-Host "  - Revision en GitHub:  cada $CheckGitHubSeconds segundos"
Write-Host "  - Presiona Ctrl+C para detener todo."
Write-Host "====================================================" -ForegroundColor Cyan

# Sincronizar cambios pendientes al iniciar
Sync-ToGitHub -Reason "inicio"

$lastSignature = ""
$changeDetectedAt = $null
$lastRemoteCheck = Get-Date

try {
    while ($true) {
        Start-Sleep -Seconds 2

        # Detectar cambios locales directamente con git status (100% confiable en PowerShell 5.1 y OneDrive)
        $statusLines = git status --porcelain
        if ($statusLines) {
            $signature = ($statusLines -join "`n")
            if ($signature -ne $lastSignature) {
                $lastSignature = $signature
                $changeDetectedAt = Get-Date
            } elseif ($changeDetectedAt -and (((Get-Date) - $changeDetectedAt).TotalSeconds -ge $DebounceSeconds)) {
                Sync-ToGitHub -Reason "cambio local"
                $lastSignature = ""
                $changeDetectedAt = $null
            }
        } else {
            $lastSignature = ""
            $changeDetectedAt = $null

            # Revisar si hubo cambios directamente en GitHub
            if (((Get-Date) - $lastRemoteCheck).TotalSeconds -ge $CheckGitHubSeconds) {
                $lastRemoteCheck = Get-Date
                Sync-FromGitHub
            }
        }
    }
} finally {
    if ($serverProcess -and -not $serverProcess.HasExited) {
        Stop-Process -Id $serverProcess.Id -Force -ErrorAction SilentlyContinue
    }
    Write-Host "Servidor y Auto-Sync detenidos." -ForegroundColor Yellow
}
