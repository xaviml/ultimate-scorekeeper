#!/usr/bin/env bash
# Puts Caddy on the server, with what is in caddy/, and starts it.
source "$(dirname "$0")/lib.sh"

: "${CLOUDFLARE_API_TOKEN:?is not set}"
ip=$(server_ip)

echo 'Updating Caddy…'
tar -C "$(dirname "$0")/caddy" -c . | on_server "$ip" 'mkdir -p /opt/caddy && tar -C /opt/caddy --no-same-owner -x'
# Through the connection's input, so that the token is not in any command line.
printf 'CLOUDFLARE_API_TOKEN=%s\nDOMAIN=%s\n' "$CLOUDFLARE_API_TOKEN" "$DOMAIN" |
  on_server "$ip" 'umask 077 && cat >/opt/caddy/.env'
on_server "$ip" 'cd /opt/caddy && docker compose up -d --build --wait --quiet-pull && docker image prune -f >/dev/null'

echo "Done: https://$DOMAIN"
