@echo off
rem Double-click to open the Zoom MS Patch Editor (Windows counterpart of "Patch Editor.command").
rem Starts the local server and opens the browser. Close this window to stop the server.
cd /d "%~dp0"
where python >nul 2>nul && (python tools\serve_editor.py & goto :end)
where py >nul 2>nul && (py tools\serve_editor.py & goto :end)
echo Python not found. Install Python 3 from https://www.python.org/downloads/
:end
pause
