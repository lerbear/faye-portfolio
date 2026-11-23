@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo   作品集本地预览:  http://127.0.0.1:8080
echo   停止: 在本窗口按 Ctrl + C
echo.
node serve.js
pause
