@echo off
setlocal enabledelayedexpansion

echo ============================================
echo   KANTO - Iniciando servidor de Karaoke
echo ============================================

set SCRIPT_DIR=%~dp0
cd /d "%SCRIPT_DIR%"

if exist ".env" (
    echo Carregando variaveis de ambiente de .env...
    for /f "usebackq tokens=1,* delims==" %%A in (".env") do (
        set "LINE=%%A"
        if not "!LINE!"=="" if not "!LINE:~0,1!"=="#" (
            set "%%A=%%B"
        )
    )
) else (
    echo [AVISO] Arquivo .env nao encontrado. Executando em modo local (H2 em memoria).
)

set JAR_FILE=kanto.jar
if not exist "%JAR_FILE%" (
    if exist "..\target\kanto-0.0.1-SNAPSHOT.jar" (
        set JAR_FILE=..\target\kanto-0.0.1-SNAPSHOT.jar
    ) else (
        echo [ERRO] Arquivo JAR nao encontrado. Copie o JAR compilado como kanto.jar para esta pasta.
        pause
        exit /b 1
    )
)

if "%SERVER_PORT%"=="" set SERVER_PORT=8080

echo Iniciando KANTO na porta %SERVER_PORT%...
start "KANTO_SERVER" /B java -jar "%JAR_FILE%" > kanto.log 2>&1

timeout /t 3 /nobreak > nul
echo.
echo KANTO iniciado!
echo Acesse no computador: http://localhost:%SERVER_PORT%
echo Logs disponiveis em: %SCRIPT_DIR%kanto.log
echo Para encerrar, execute parar.bat
echo.
endlocal
