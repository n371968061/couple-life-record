@echo off
chcp 65001 >nul
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo 没有找到 Node.js，无法启动本地网站。
  echo 请先安装 Node.js，或者直接双击 index.html 预览静态页面。
  pause
  exit /b 1
)

echo 正在启动情侣生活记录网站...
echo.
echo 浏览器会自动打开：http://127.0.0.1:5173
echo 这个黑色窗口不要关闭，关闭后网站也会停止。
echo.

start "" powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 1; Start-Process 'http://127.0.0.1:5173'"
node server.cjs

echo.
echo 网站已停止。
pause
