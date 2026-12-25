# Start SyncForge local development environment (Postgres + Backend + Frontend)
$ErrorActionPreference = "Stop"

Write-Host "Starting PostgreSQL container..." -ForegroundColor Cyan
docker compose up -d postgres

if (Test-Path "C:\Program Files\Java\jdk-21") {
    $env:JAVA_HOME = "C:\Program Files\Java\jdk-21"
}

Write-Host "Starting Spring Boot backend on http://localhost:8080..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PSScriptRoot\..\backend'; `$env:JAVA_HOME='$env:JAVA_HOME'; .\mvnw.cmd spring-boot:run"

Write-Host "Starting Vite frontend on http://localhost:5173..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$PSScriptRoot\..\frontend'; npm run dev"
