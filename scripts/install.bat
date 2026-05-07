@echo off
setlocal

set "ROOT=%~dp0.."

echo.
echo ============================================
echo  FitCoach AI - First-time Install
echo ============================================
echo  Steps:
echo    1) Create backend Python venv
echo    2) Install backend deps
echo    3) Install frontend npm deps
echo  This may take 3-10 minutes.
echo.
pause

echo.
echo [1/3] Creating backend venv ...
if not exist "%ROOT%\backend\venv" (
    python -m venv "%ROOT%\backend\venv"
    if errorlevel 1 goto :py_err
) else (
    echo    Already exists, skipping.
)

echo.
echo [2/3] Installing backend deps ...
"%ROOT%\backend\venv\Scripts\python.exe" -m pip install --upgrade pip
"%ROOT%\backend\venv\Scripts\python.exe" -m pip install --prefer-binary -r "%ROOT%\backend\requirements.txt"
if errorlevel 1 goto :pip_err

echo.
echo [3/3] Installing frontend deps ...
pushd "%ROOT%\frontend"
call npm install
popd
if errorlevel 1 goto :npm_err

echo.
echo ============================================
echo  Install complete.
echo  Now double-click scripts\start.bat to run.
echo ============================================
pause
exit /b 0

:py_err
echo.
echo [FAIL] Could not create Python venv. Check that 'python' is on PATH.
pause
exit /b 1

:pip_err
echo.
echo [FAIL] Backend deps install failed.
pause
exit /b 1

:npm_err
echo.
echo [FAIL] Frontend deps install failed. Check that 'node'/'npm' are on PATH.
pause
exit /b 1
