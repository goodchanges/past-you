#!/usr/bin/env bash
# Copies the code to court-main and restarts it. Never touches the diary in data/.
set -euo pipefail
cd "$(dirname "$0")/.."
export MSYS_NO_PATHCONV=1
FLY=${FLY:-fly}; ORG=${ORG:-personal}
tar cz server.js package.json lib public | "$FLY" sprites exec -s court-main -o "$ORG" --stdin -- \
  bash -c 'mkdir -p ~/court && cd ~/court && rm -rf lib public && tar xz && sync'
"$FLY" sprites exec -s court-main -o "$ORG" -- bash -c '
  if sprite-env services get http 2>/dev/null | grep -q court/server.js; then sprite-env services restart http >/dev/null
  else sprite-env services create http --cmd node --args /home/sprite/court/server.js --http-port 8080 --dir /home/sprite/court; echo; fi
  for i in $(seq 1 20); do curl -sf -m 2 localhost:8080/healthz && echo && exit 0; sleep 0.5; done
  echo "The court did not start:"; sprite-env services logs http --lines 30; exit 1'
