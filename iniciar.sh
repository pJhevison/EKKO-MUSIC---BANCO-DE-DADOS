#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
if [ "$1" = "apresentacao" ]; then export EKKO_MINIMO_SEGUNDOS=10; modo=apresentacao; else export EKKO_MINIMO_SEGUNDOS=30; modo=oficial; fi
echo "Modo: $modo - uma reprodução conta a partir de ${EKKO_MINIMO_SEGUNDOS} s ouvidos."
docker info > /dev/null 2>&1 || { echo "[ERRO] Docker não está em execução."; exit 1; }
echo "[1/3] Preparando os contêineres..."
docker compose up -d --build
echo "[2/3] Aguardando o Neo4j e a API..."
for i in $(seq 1 180); do
  if curl -fs http://localhost:8080/api/health > /dev/null; then ok=1; break; fi
  sleep 2
done
[ -z "$ok" ] && { echo "[AVISO] A API ainda não respondeu. Veja: docker compose logs -f api"; exit 1; }
cat <<'TXT'

  EKKO Music está no ar
    Aplicação ........ http://localhost:8080
    HTTPS ............ https://localhost:8443  (certificado local)
    Neo4j Browser .... http://localhost:7474   neo4j / ekkomusic2026
    Administrador .... admin@ekko.com    / Ekko@2026
    Ouvinte .......... ouvinte@ekko.com  / Ekko@2026
    Ouvinte 15 anos .. jovem@ekko.com    / Ekko@2026
TXT
(command -v xdg-open > /dev/null && xdg-open http://localhost:8080) || (command -v open > /dev/null && open http://localhost:8080) || true
