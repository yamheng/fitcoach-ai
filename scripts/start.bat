@echo off
setlocal

set "ROOT=%~dp0.."
pushd "%ROOT%"

echo.
echo ============================================
echo  FitCoach AI - Starting
echo ============================================
echo.

if not exist "%ROOT%\backend\venv\Scripts\python.exe" (
    echo [ERROR] Backend venv not found at: %ROOT%\backend\venv
    echo Please run scripts\install.bat first.
    echo.
    pause
    exit /b 1
)

if not exist "%ROOT%\frontend\node_modules" (
    echo [ERROR] Frontend deps not installed: %ROOT%\frontend\node_modules
    echo Please run scripts\install.bat first.
    echo.
    pause
    exit /b 1
)

echo Starting backend on http://localhost:8000 ...
start "FitCoach Backend" cmd /k "cd /d %ROOT%\backend && venv\Scripts\python.exe run.py"

timeout /t 3 /nobreak >nul

echo Starting frontend on http://localhost:5173 ...
start "FitCoach Frontend" cmd /k "cd /d %ROOT%\frontend && npm run dev -- --host"

timeout /t 6 /nobreak >nul

echo.
echo ============================================
echo  Access URLs
echo ============================================
python "%ROOT%\scripts\show-qr.py" --port 5173
if errorlevel 1 (
    echo Open http://localhost:5173 in your browser.
    echo For phone access: connect phone to same WiFi and open http://YOUR-PC-IP:5173
)

echo.
echo Two new windows show backend and frontend logs.
echo Keep them open. Close them to stop the services.
echo.
pause
popd
