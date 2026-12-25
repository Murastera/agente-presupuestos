@echo off
rem Windows: doble clic para abrir la app.
chcp 65001 >nul
cd /d "%~dp0"
where npm >nul 2>nul
if errorlevel 1 (
  echo Falta Node.js. Se descarga gratis en https://nodejs.org/es/download
  echo Instálalo y vuelve a hacer doble clic aquí.
  start "" "https://nodejs.org/es/download"
  pause
  exit /b 1
)
if not exist node_modules\pdfkit call npm install --omit=dev --no-audit --no-fund
call npm start
pause
