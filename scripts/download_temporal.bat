@echo off
echo Downloading and installing Temporal CLI locally...
powershell -ExecutionPolicy Bypass -File "%~dp0download_temporal.ps1"
pause
