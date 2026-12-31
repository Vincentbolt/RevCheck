@echo off
REM Stops the RevCheck backend (java) and web (node) processes started by start-revcheck.bat
echo [RevCheck] Stopping RevCheck processes...
taskkill /FI "WINDOWTITLE eq RevCheck Backend*" /T /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq RevCheck Web*" /T /F >nul 2>&1
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":8080 .*LISTENING"') do taskkill /PID %%p /F >nul 2>&1
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":5173 .*LISTENING"') do taskkill /PID %%p /F >nul 2>&1
echo [RevCheck] Done.
