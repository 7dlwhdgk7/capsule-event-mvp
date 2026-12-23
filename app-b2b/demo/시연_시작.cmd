@echo off
rem Starts the app for the demo and opens the demo helper page in the browser.
rem Keep this window open during the demo. Close it when the demo is over.
title Capsule event demo - keep this window open
cd /d "%~dp0.."
call npm run dev -- --port 5174 --strictPort --open /demo/
echo.
echo If you see 'Port 5174 is already in use', the app is already running.
echo Open http://localhost:5174/demo/ in the browser.
pause
