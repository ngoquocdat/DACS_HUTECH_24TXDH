@echo off
cd /d "%~dp0"
where npm >nul 2>&1
if errorlevel 1 (
  echo Install Node.js LTS with npm first.
  pause
  exit /b 1
)
if not exist node_modules\.bin\vite.cmd (
  call npm ci --no-audit --no-fund
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
call node_modules\.bin\vite.cmd --config vite.customer-demo.mjs
if errorlevel 1 pause
