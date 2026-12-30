@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
"runtime\python.exe" -I -X utf8 setup_vision.py
if errorlevel 1 goto failed
"runtime\python.exe" -I -X utf8 bridge.py --vision
if not errorlevel 1 exit /b
:failed
pause
exit /b 1
