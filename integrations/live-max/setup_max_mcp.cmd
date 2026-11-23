@echo off
rem BACKGROUND-BUILD-01: copy the Max MCP agent files into this folder (live-max) and the MCP server to Documents\Creative-Workstation\mcp\maxmsp-mcp.
rem 원본: maxmsp-mcp(MIT, ersatzben fork of tiianhk/MaxMSP-MCP-Server). 사용: setup_max_mcp.cmd "<maxmsp-mcp 폴더>"
set SRC=%~1
if "%SRC%"=="" set SRC=%USERPROFILE%\Documents\Creative-Workstation\mcp-trial\maxmsp-mcp
set HERE=%~dp0
set DST=%USERPROFILE%\Documents\Creative-Workstation\mcp\maxmsp-mcp
robocopy "%SRC%" "%DST%" /E /NFL /NDL /NJH /NP /XD .git
copy /Y "%SRC%\MaxMSP_Agent\max_mcp.js" "%HERE%"
copy /Y "%SRC%\MaxMSP_Agent\max_mcp_v8_add_on.js" "%HERE%"
copy /Y "%SRC%\LICENSE" "%HERE%MAXMSP_MCP_LICENSE.txt"
robocopy "%SRC%\MaxMSP_Agent\node_modules" "%HERE%node_modules" /E /NFL /NDL /NJH /NP
if exist "%DST%\server.py" (echo CW: Max MCP ready) else (echo CW: copy failed)
exit /b 0
