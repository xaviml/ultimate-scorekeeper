#!/usr/bin/env bash
# Puts a version of the app on the server and waits until it answers. GitHub
# Actions runs it on every merge, after the migrations, which are not done here.
# It can be run again, also after one that was cut halfway.
#   deploy.sh [commit]   the full hash of a commit on main; without it, the latest
source "$(dirname "$0")/lib.sh"

version=${1:-latest}
ip=$(server_ip)

echo "Deploying $version…"
# The file only replaces the last one once its image is on the server, so a
# failed download leaves everything as it was.
sed "s/:latest$/:$version/" "$(dirname "$0")/app/docker-compose.yml" | on_server "$ip" '
  set -e
  cd /opt/ultiscorekeeper
  # If the connection was lost, the last run may still be going here: wait for it.
  exec 9<.
  flock 9
  if ! grep -q "^DATABASE_URL=." .env; then
    echo "Error: DATABASE_URL is not set in $PWD/.env" >&2
    exit 1
  fi
  cat >next.yml
  docker compose -f next.yml pull --quiet
  mv next.yml docker-compose.yml
  docker compose up -d --wait --remove-orphans
  docker image prune --all --force >/dev/null
'

echo "Done: https://$DOMAIN/health"
