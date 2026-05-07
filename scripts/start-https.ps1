# 启动 Vite + 自签 HTTPS，手机端即可正常获取摄像头权限。
# 需要一次性安装 @vitejs/plugin-basic-ssl

$root = Split-Path -Parent $PSScriptRoot
$frontend = Join-Path $root "frontend"

if (-not (Test-Path (Join-Path $frontend "node_modules\@vitejs\plugin-basic-ssl"))) {
    Write-Host "安装 @vitejs/plugin-basic-ssl ..." -ForegroundColor Cyan
    Push-Location $frontend
    npm install --save-dev @vitejs/plugin-basic-ssl
    Pop-Location
}

Write-Host "以 HTTPS 模式启动前端（首次打开需在手机浏览器里点继续访问）" -ForegroundColor Yellow
Push-Location $frontend
$env:VITE_HTTPS = "1"
npx vite --host --https
Pop-Location
