#!/usr/bin/env bash
# Puts what is on main on the server and starts it, with Caddy in front. The
# first time it also creates the app's .env, which later runs leave alone.
source "$(dirname "$0")/lib.sh"

: "${CLOUDFLARE_API_TOKEN:?is not set}"
ip=$(server_ip)

echo 'Updating the app…'
on_server "$ip" "DOMAIN='$DOMAIN' bash -s" <<'REMOTE'
set -euo pipefail
app=/opt/ultiscorekeeper
if [[ ! -d $app ]]; then
  git clone --quiet https://github.com/xaviml/ultimate-scorekeeper.git "$app"
fi
cd "$app"
git pull --quiet --ff-only
if [[ ! -f .env ]]; then
  (umask 077 && echo "PUBLIC_URL=https://$DOMAIN" >.env)
fi
docker compose up -d --build --wait --quiet-pull
git log -1 --format='Running %h: %s'
REMOTE

echo 'Updating Caddy…'
tar -C "$(dirname "$0")/caddy" -c . | on_server "$ip" 'mkdir -p /opt/caddy && tar -C /opt/caddy --no-same-owner -x'
# Through the connection's input, so that the token is not in any command line.
printf 'CLOUDFLARE_API_TOKEN=%s\nDOMAIN=%s\n' "$CLOUDFLARE_API_TOKEN" "$DOMAIN" |
  on_server "$ip" 'umask 077 && cat >/opt/caddy/.env'
on_server "$ip" 'cd /opt/caddy && docker compose up -d --build --wait --quiet-pull && docker image prune -f >/dev/null'

echo "Done: https://$DOMAIN/health"
