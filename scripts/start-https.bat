@echo off
setlocal
set "ROOT=%~dp0.."

echo Starting frontend with self-signed HTTPS (required for phone camera).

if not exist "%ROOT%\frontend\node_modules\@vitejs\plugin-basic-ssl" (
    echo Installing @vitejs/plugin-basic-ssl ...
    pushd "%ROOT%\frontend"
    call npm install --save-dev @vitejs/plugin-basic-ssl
    popd
)

echo Starting backend ...
start "FitCoach Backend" cmd /k "cd /d %ROOT%\backend && venv\Scripts\python.exe run.py"
timeout /t 3 /nobreak >nul

echo Starting HTTPS frontend (env VITE_HTTPS=1) ...
start "FitCoach Frontend HTTPS" cmd /k "cd /d %ROOT%\frontend && set VITE_HTTPS=1 && npx vite --host"
timeout /t 6 /nobreak >nul

python "%ROOT%\scripts\show-qr.py" --port 5173 --scheme https
echo.
echo First time on phone: browser will warn about untrusted certificate.
echo Tap "Advanced" / "Continue" to proceed.
pause
