@echo off
rem Renat Table — Laya 실행기 켜기(127.0.0.1:8765, 이 컴퓨터만). 창을 닫으면 멈춤.
cd /d "%~dp0"
set USE_TF=0
start "" ".venv\Scripts\pythonw.exe" server.py --preload
