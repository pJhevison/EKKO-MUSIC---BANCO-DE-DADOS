@echo off
setlocal
cd /d "%~dp0"
title EKKO Music
set "EKKO_MODO=oficial"
set "EKKO_MINIMO_SEGUNDOS=30"
if /i "%~1"=="apresentacao" (
  set "EKKO_MODO=apresentacao"
  set "EKKO_MINIMO_SEGUNDOS=10"
)
echo.
echo   =============================================
echo     EKKO Music - iniciando
echo   =============================================
echo.
echo   Modo: %EKKO_MODO% - uma reproducao conta a partir de %EKKO_MINIMO_SEGUNDOS% segundos ouvidos.
echo.
docker info >nul 2>&1
if errorlevel 1 (
  echo   [ERRO] O Docker Desktop nao esta em execucao.
  echo          Abra o Docker Desktop, espere ficar pronto e execute este arquivo novamente.
  echo.
  pause
  exit /b 1
)
echo   [1/3] Preparando os conteineres (na primeira vez baixa imagens e dependencias: 3 a 8 minutos)...
docker compose up -d --build
if errorlevel 1 (
  echo.
  echo   [ERRO] Falha ao iniciar os conteineres. Veja a mensagem acima.
  echo          Dica: portas 8080, 8443, 3000, 7474 e 7687 precisam estar livres.
  pause
  exit /b 1
)
echo.
echo   [2/3] Aguardando o banco Neo4j e a API ficarem prontos...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ok=$false; for($i=0;$i -lt 180;$i++){ try { $r=Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 http://localhost:8080/api/health; if($r.StatusCode -eq 200){$ok=$true; break} } catch {}; Start-Sleep -Seconds 2 }; if(-not $ok){ exit 1 }"
if errorlevel 1 (
  echo   [AVISO] A API ainda nao respondeu. Acompanhe com:  docker compose logs -f api
  pause
  exit /b 1
)
echo.
echo   [3/3] Pronto!
echo.
echo   ==================================================================
echo     EKKO Music esta no ar
echo.
echo     Aplicacao ............ http://localhost:8080
echo     Aplicacao (HTTPS) .... https://localhost:8443   (certificado local)
echo     API (saude) .......... http://localhost:8080/api/health
echo     Neo4j Browser ........ http://localhost:7474    usuario neo4j / senha ekkomusic2026
echo.
echo     Administrador ........ admin@ekko.com     senha Ekko@2026
echo     Ouvinte (25 anos) .... ouvinte@ekko.com   senha Ekko@2026
echo     Ouvinte (15 anos) .... jovem@ekko.com     senha Ekko@2026
echo.
echo     Modo ................. %EKKO_MODO% (minimo de %EKKO_MINIMO_SEGUNDOS% s por reproducao)
echo                            iniciar.bat apresentacao  = 10 s
echo                            iniciar.bat               = 30 s (oficial)
echo.
echo     Na primeira execucao as musicas reais sao importadas em segundo
echo     plano (1 a 3 minutos). Para parar o sistema: parar.bat
echo   ==================================================================
echo.
start "" http://localhost:8080
echo   Mostrando os registros da API (feche esta janela quando quiser; o sistema continua rodando).
echo.
docker compose logs -f --tail 30 api
