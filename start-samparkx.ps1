# SamparkX Windows Startup Script
# Starts Java 25 Spring Boot + TCP Server (8080/9090), waits for health, then starts React Vite (5173).

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir = Join-Path $RootDir "backend"
$FrontendDir = Join-Path $RootDir "frontend"

Write-Host "=====================================================" -ForegroundColor Cyan
Write-Host " SamparkX — Starting Backend, TCP Server & Frontend" -ForegroundColor Cyan
Write-Host "=====================================================" -ForegroundColor Cyan

function Test-PortListening([int]$Port) {
    try {
        $conn = New-Object System.Net.Sockets.TcpClient
        $conn.Connect("127.0.0.1", $Port)
        $conn.Close()
        return $true
    } catch {
        return $false
    }
}

# 1. Start Backend if port 8080 is not already listening
if (Test-PortListening 8080) {
    Write-Host "[OK] Backend already listening on port 8080." -ForegroundColor Yellow
} else {
    Write-Host "[1/2] Launching Java 25 Spring Boot & TCP Server..." -ForegroundColor Green
    Start-Process -FilePath "cmd.exe" `
        -ArgumentList "/k", "cd /d `"$BackendDir`" && .\mvnw.cmd spring-boot:run" `
        -WindowStyle Normal

    Write-Host "Waiting for http://localhost:8080/api/health ..." -NoNewline
    $healthy = $false
    for ($i = 0; $i -lt 45; $i++) {
        Start-Sleep -Seconds 2
        Write-Host "." -NoNewline
        try {
            $resp = Invoke-RestMethod -Uri "http://localhost:8080/api/health" -TimeoutSec 2
            if ($resp.status -eq "UP") {
                $healthy = $true
                break
            }
        } catch {
            # Still starting
        }
    }
    Write-Host ""
    if (-not $healthy) {
        Write-Host "[ERROR] Backend did not become healthy on port 8080 in time. Check the backend terminal window." -ForegroundColor Red
        exit 1
    }
    Write-Host "[OK] Backend UP (REST: 8080, TCP ServerSocket: 9090)" -ForegroundColor Green
}

# 2. Start Frontend if port 5173 is not already listening
if (Test-PortListening 5173) {
    Write-Host "[OK] Frontend already listening on port 5173." -ForegroundColor Yellow
} else {
    Write-Host "[2/2] Launching React Vite Frontend..." -ForegroundColor Green
    Start-Process -FilePath "cmd.exe" `
        -ArgumentList "/k", "cd /d `"$FrontendDir`" && npm run dev" `
        -WindowStyle Normal
}

Write-Host ""
Write-Host "Endpoints:" -ForegroundColor Cyan
Write-Host "  Frontend : http://localhost:5173"
Write-Host "  Backend  : http://localhost:8080/api/health"
Write-Host "  TCP Port : 127.0.0.1:9090"
Write-Host ""
Write-Host "TCP Demo Clients (run in separate terminals with your Organization UUID):" -ForegroundColor Cyan
Write-Host "  java `"$BackendDir\tcp-demo\ControlRoomClient.java`" <ORGANIZATION_UUID>"
Write-Host "  java `"$BackendDir\tcp-demo\ResponderClient.java`" <ORGANIZATION_UUID>"
