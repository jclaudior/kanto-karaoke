@echo off
setlocal

echo ============================================
echo   KANTO - Encerrando servidor de Karaoke
echo ============================================

for /f "tokens=2 delims=," %%P in ('wmic process where "name='java.exe' and commandline like '%%kanto%%'" get processid /format:csv ^| findstr /r "[0-9]"') do (
    echo Encerrando processo PID %%P...
    taskkill /PID %%P /F > nul 2>&1
)

echo Servidor KANTO encerrado.
endlocal
