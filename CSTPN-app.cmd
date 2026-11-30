@echo off
rem CSTPN Desktop App Patch
rem Usage: CSTPN-app.cmd            install
rem        CSTPN-app.cmd -DryRun    dry run
rem        CSTPN-app.cmd -Rollback  remove
setlocal
chcp 65001 >nul
where pwsh >nul 2>nul
if errorlevel 1 goto legacy
pwsh -NoProfile -ExecutionPolicy Bypass -File "%~dp0CSTPN-app.ps1" %*
goto finish
:legacy
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0CSTPN-app.ps1" %*
:finish
set CODE=%errorlevel%
if not "%~1"=="" exit /b %CODE%
echo.
pause
exit /b %CODE%
