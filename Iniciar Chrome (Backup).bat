@echo off
cd /d "%~dp0"

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0src\launchSideBySide.ps1"
if errorlevel 1 (
  echo.
  echo Ocorreu um erro ao abrir as janelas.
  pause
  exit /b 1
)
