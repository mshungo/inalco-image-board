@echo off
rem INALCO image board: build the practice demo and publish it to GitHub Pages (demo/).
chcp 65001 >nul
cd /d "%~dp0"
node tools\demo.mjs publish
pause
