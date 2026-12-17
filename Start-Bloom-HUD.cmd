@echo off
cd /d "%~dp0"
if not exist out\index.html (echo Build the static preview first. & pause & exit /b 1)
echo Bloom: http://127.0.0.1:3196/
python -m http.server 3196 --bind 127.0.0.1 --directory out
