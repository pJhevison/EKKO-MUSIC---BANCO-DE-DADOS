@echo off
cd /d "%~dp0\.."
echo Teste de carga k6 (RNF01): 50 usuarios virtuais. Duracao padrao: 10 minutos.
echo Para um teste rapido, rode:  set DURACAO=1m ^&^& testes\carga.bat
echo.
docker compose --profile testes run --rm --no-deps k6
echo.
pause
