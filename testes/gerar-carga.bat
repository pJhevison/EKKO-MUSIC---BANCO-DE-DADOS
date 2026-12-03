@echo off
cd /d "%~dp0\.."
echo Gerando a base de teste no Neo4j: 1.000 usuarios e 100.000 reproducoes (pode levar alguns minutos).
echo Para outros valores no PowerShell:  $env:USUARIOS=500; $env:REPRODUCOES=20000; .\testes\gerar-carga.bat
echo.
docker compose exec -e USUARIOS -e REPRODUCOES api node testes/gerar-carga.mjs
echo.
pause
