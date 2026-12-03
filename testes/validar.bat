@echo off
cd /d "%~dp0\.."
echo Executando a validacao automatica dos requisitos contra o sistema em execucao...
echo.
docker compose exec api node testes/validar.mjs
echo.
pause
