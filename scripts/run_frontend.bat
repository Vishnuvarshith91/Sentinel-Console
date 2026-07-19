@echo off
cd "%~dp0..\frontend"

if not exist "node_modules" (
    echo [INFO] node_modules folder is missing. Running npm install first...
    call npm install
)

echo.
echo Starting Next.js Frontend server...
call npm run dev
pause
