@echo off
title Cuentas
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
    echo Preparando la app por primera vez, espera un momento...
    python -m venv .venv || goto error
    ".venv\Scripts\python.exe" -m pip install -r requirements.txt || goto error
)
echo Para cerrar la app, cierra esta ventana.
".venv\Scripts\python.exe" run.py || goto error
exit /b 0
:error
echo.
echo La app no pudo arrancar. El mensaje de error esta arriba.
pause
exit /b 1
