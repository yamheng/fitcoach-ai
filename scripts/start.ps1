# 一键启动：同时拉起后端和前端（两个新窗口）
param(
    [int]$BackendPort = 8000,
    [int]$FrontendPort = 5173
)

$root = Split-Path -Parent $PSScriptRoot

Write-Host "启动后端 (http://localhost:$BackendPort) ..." -ForegroundColor Cyan
$backendCmd = "cd '$root\backend'; .\venv\Scripts\Activate.ps1; python run.py"
Start-Process -WindowStyle Normal powershell -ArgumentList "-NoExit", "-Command", $backendCmd

Start-Sleep -Seconds 2

Write-Host "启动前端 (http://localhost:$FrontendPort) ..." -ForegroundColor Cyan
$frontendCmd = "cd '$root\frontend'; npm run dev -- --host"
Start-Process -WindowStyle Normal powershell -ArgumentList "-NoExit", "-Command", $frontendCmd

Start-Sleep -Seconds 3

Write-Host ""
Write-Host "显示手机访问二维码..." -ForegroundColor Yellow
try {
    python "$root\scripts\show-qr.py" --port $FrontendPort
} catch {
    Write-Host "生成二维码失败（可忽略，上面的 URL 直接用）" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "若摄像头被手机浏览器拦截（要求 HTTPS），运行 scripts\start-https.ps1" -ForegroundColor Gray
