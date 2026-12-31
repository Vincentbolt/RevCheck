@echo off
REM ─────────────────────────────────────────────────────────────────────────
REM  RevCheck for Windows (Command Prompt)  -  D:\RevCheck
REM  Starts PostgreSQL (if installed as a service), the backend and the web app.
REM  Requirements: JDK 21, Maven 3.9+, Node.js 20+, PostgreSQL 15+
REM ─────────────────────────────────────────────────────────────────────────
setlocal
cd /d "%~dp0.."

if not exist .env (
  echo [RevCheck] .env not found. Copy .env.example to .env and set the values first.
  exit /b 1
)

echo [RevCheck] Starting PostgreSQL service (if installed)...
sc query RevCheckPG 2>nul | find "RUNNING" >nul || net start postgresql-x64-17 2>nul

echo [RevCheck] Building backend (skipping tests)...
cd backend
if not exist target\revcheck-backend.jar call mvn -B -q -DskipTests package
if errorlevel 1 ( echo [RevCheck] Backend build failed. & exit /b 1 )

echo [RevCheck] Starting backend on http://localhost:8080 ...
start "RevCheck Backend" cmd /c "java -jar target\revcheck-backend.jar --spring.config.import=optional:file:../.env[.properties]"

cd ..
echo [RevCheck] Installing web dependencies (first run only) and starting http://localhost:5173 ...
cd frontend
if not exist node_modules call npm install
start "RevCheck Web" cmd /c "npm run dev"

echo.
echo [RevCheck] Web app:   http://localhost:5173
echo [RevCheck] API docs:  http://localhost:8080/api/docs-ui.html
echo [RevCheck] Sign in with the demo owner account listed in README.md (section "Demo data").
endlocal
