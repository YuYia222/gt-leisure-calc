@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 已在本机 8080 端口启动，浏览器打开 http://127.0.0.1:8080/
start "" http://127.0.0.1:8080/
python -m http.server 8080