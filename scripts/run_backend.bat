@echo off
cd /d "%~dp0.."
set PYTHONPATH=%cd%
echo Starting FastAPI Backend server...
cd backend
call venv\Scripts\activate
python -m uvicorn app:app --reload --port 8000
pause
