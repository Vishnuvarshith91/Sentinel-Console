@echo off
cd /d "%~dp0.."
echo Connecting to PostgreSQL and creating database tables...

set "PSQL_PATH="

:: Scan default paths, including the new pgAdmin 4/runtime path in PostgreSQL 18
for /d %%D in ("C:\Program Files\PostgreSQL\*") do (
    if exist "%%D\bin\psql.exe" (
        set "PSQL_PATH=%%D\bin\psql.exe"
    ) else if exist "%%D\pgAdmin 4\runtime\psql.exe" (
        set "PSQL_PATH=%%D\pgAdmin 4\runtime\psql.exe"
    )
)

if not defined PSQL_PATH (
    echo.
    echo [ERROR] psql.exe was not found in standard paths.
    echo Please ensure PostgreSQL is installed.
    echo.
    pause
    exit /b 1
)

echo Found PostgreSQL utility at: "%PSQL_PATH%"
"%PSQL_PATH%" -U postgres -d order_supervisor -f sql/001_init.sql
echo Done.
pause
