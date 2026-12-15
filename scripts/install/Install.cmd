@echo off
setlocal
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" %*
set "EXIT_CODE=%ERRORLEVEL%"
if not "%EXIT_CODE%"=="0" (
    echo.
    echo Installation failed. Read the message above and try again.
)
if not defined SMARTTRANSLATE_NO_PAUSE pause
exit /b %EXIT_CODE%
