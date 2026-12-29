@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
"runtime\python.exe" -I -X utf8 "bridge.py"
if errorlevel 1 pause
