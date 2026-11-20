@echo off
rem UX-R5-02 one-touch setup: IExpress unpacks to a temp folder and runs install.ps1 (a small setup window shows progress)
powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0install.ps1"
