@echo off
rem CSTPN Desktop Patch Launcher
rem Starts cst-server with --static-dir, then launches cst-pilot.exe.
rem Usage: CSTPN-desktop.cmd              launch with patches
rem        CSTPN-desktop.cmd -Restart     kill old processes first
rem        CSTPN-desktop.cmd -DryRun      check environment only
setlocal
chcp 65001 >nul
where pwsh >nul 2>nul
if errorlevel 1 goto legacy
pwsh -NoProfile -ExecutionPolicy Bypass -File "%~dp0CSTPN-desktop.ps1" %*
goto finish
:legacy
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0CSTPN-desktop.ps1" %*
:finish
set CODE=%errorlevel%
if not "%~1"=="" exit /b %CODE%
echo.
pause
exit /b %CODE%
