@echo off
cd /d "%~dp0"
node --version >nul 2>&1
if errorlevel 1 (
 echo Install Node.js 24 from https://nodejs.org/ and run Start.cmd again.
 pause
 exit /b 1
)
node start.mjs
pause
