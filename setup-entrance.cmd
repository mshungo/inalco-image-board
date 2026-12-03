@echo off
rem INALCO image board: one-time setup of the fixed entrance link on GitHub Pages.
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup-entrance.ps1" -NoPause
pause
