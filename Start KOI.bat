@echo off
setlocal
title KOI - close this window to stop
cd /d "%~dp0"
where uv >nul 2>nul || (echo KOI needs uv. Install it with:  winget install astral-sh.uv  then open this file again.& pause & exit /b 1)
where npm >nul 2>nul || (echo KOI needs Node.js. Install it with:  winget install OpenJS.NodeJS.LTS  then open this file again.& pause & exit /b 1)
curl.exe -s -m 3 http://127.0.0.1:8000/api/health | find "master_stale" >nul && goto open
netstat -ano | findstr /r /c:":3000 .*LISTENING" /c:":8000 .*LISTENING" >nul && (echo Another program is using port 3000 or 8000. Close it and try again.& pause & exit /b 1)
rem Local use: no accounts, and the pages talk to this PC.
set "KOI_ACCOUNTS="
set "KOI_DATABASE_URL="
set "KOI_BACKEND_URL="
echo Getting KOI ready. The first time takes a few minutes...
cd backend
call uv sync --frozen --no-dev --quiet || goto failed
cd ..\frontend
call npm install --no-audit --no-fund --loglevel=error || goto failed
call npm run build || goto failed
cd ..\backend
start "" /b uv run --frozen --no-dev uvicorn koi.api:app --port 8000 --log-level warning --timeout-keep-alive 120
cd ..\frontend
start "" /b node node_modules\next\dist\bin\next start -H 127.0.0.1 -p 3000
set tries=0
:wait
set /a tries+=1
if %tries% gtr 90 goto failed
ping -n 2 127.0.0.1 >nul
curl.exe -s -f -m 3 -o nul http://127.0.0.1:8000/api/health || goto wait
curl.exe -s -f -m 3 -o nul http://127.0.0.1:3000/discover || goto wait
:open
if not defined KOI_NO_BROWSER start "" http://localhost:3000/discover
echo.
echo KOI is open in your browser: http://localhost:3000/discover
echo Keep this window open while you use KOI. Close it to stop.
:hold
pause >nul
goto hold
:failed
echo KOI did not start. The messages above say why.
pause
exit /b 1