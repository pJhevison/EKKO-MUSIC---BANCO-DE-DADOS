@echo off
cd /d "%~dp0\.."
echo Medindo quantas reproducoes por segundo a API registra e conferindo no Neo4j.
echo Padrao: 50 envios simultaneos por 60 segundos. Exemplo com recalculo no meio do teste:
echo   No PowerShell:  $env:RECALCULAR=1; $env:DURACAO_S=120; .\testes\vazao.bat
echo.
docker compose exec -e DURACAO_S -e CONCORRENCIA -e RECALCULAR api node testes/vazao.mjs
echo.
pause
