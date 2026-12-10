#!/usr/bin/env bash
# Aggiorna e riavvia Omen sull'Ubuntu: ./aggiorna.sh
set -e
cd "$(dirname "$0")"
git pull
docker build -t omen .
docker rm -f omen 2>/dev/null || true
docker run -d --name omen --restart unless-stopped --network host \
  -e RUVIEW_URL=http://127.0.0.1:3100 \
  -e RUVIEW_TOKEN_FILE=/run/secrets/ruview_token \
  -v "$PWD/data:/data" \
  -v "$PWD/ruview-token.txt:/run/secrets/ruview_token:ro" \
  omen
sleep 3
docker logs omen --tail 5
echo "Omen aggiornato: http://$(hostname -I | awk '{print $1}'):8088"
