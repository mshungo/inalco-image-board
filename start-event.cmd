@echo off
rem INALCO image board: double-click to start the server and the public Cloudflare tunnel.
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-event.ps1"
pause
