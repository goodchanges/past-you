#!/usr/bin/env bash
# Copies the code to a Sprite and restarts it. Never touches the diary or the key.
# Usage: scripts/deploy.sh court | bailiff
set -euo pipefail
cd "$(dirname "$0")/.."
export MSYS_NO_PATHCONV=1
FLY=${FLY:-fly}; ORG=${ORG:-personal}
case "${1:-court}" in
  court)   SPRITE=court-main;    MAIN=server.js ;;
  bailiff) SPRITE=court-bailiff; MAIN=bailiff.js ;;
  *) echo "Usage: scripts/deploy.sh court | bailiff"; exit 2 ;;
esac
tar cz "$MAIN" package.json lib public | "$FLY" sprites exec -s "$SPRITE" -o "$ORG" --stdin -- \
  bash -c 'mkdir -p ~/court && cd ~/court && rm -rf lib public && tar xz && sync'
"$FLY" sprites exec -s "$SPRITE" -o "$ORG" -- bash -c '
  if sprite-env services get http 2>/dev/null | grep -q "court/'"$MAIN"'"; then sprite-env services restart http >/dev/null
  else sprite-env services create http --cmd node --args /home/sprite/court/'"$MAIN"' --http-port 8080 --dir /home/sprite/court >/dev/null; fi
  for i in $(seq 1 20); do curl -sf -m 2 localhost:8080/healthz && echo && exit 0; sleep 0.5; done
  echo "It did not start:"; sprite-env services logs http --lines 30; exit 1'
