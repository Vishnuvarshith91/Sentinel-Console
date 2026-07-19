@echo off
cd /d "%~dp0.."
set PYTHONPATH=%cd%
echo Starting Temporal Python Worker...
call backend\venv\Scripts\activate
python -m temporal.worker
pause
