@echo off
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 (python tools\abrir_rr.py) else (py -3 tools\abrir_rr.py)
pause
