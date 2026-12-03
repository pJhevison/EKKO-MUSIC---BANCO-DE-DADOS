@echo off
cd /d "%~dp0"
echo Parando o EKKO Music (os dados continuam salvos nos volumes do Docker)...
docker compose stop
echo Pronto. Para iniciar novamente, execute iniciar.bat
pause
