@echo off
cd /d "%~dp0"
py -m pip install -r requirements.txt
py -m PyInstaller --onefile --noconsole --name CCTVScanner main.py
echo.
echo Selesai. EXE ada di folder dist.
pause
