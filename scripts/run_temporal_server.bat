@echo off
cd /d "%~dp0.."
set "TEMPORAL_PATH="

if exist "temporal-cli\temporal.exe" (
    set "TEMPORAL_PATH=temporal-cli\temporal.exe"
) else (
    set "TEMPORAL_PATH=temporal"
)

echo Starting Temporal dev server...
"%TEMPORAL_PATH%" server start-dev
pause
