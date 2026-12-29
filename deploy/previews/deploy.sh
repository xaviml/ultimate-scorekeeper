#!/usr/bin/env bash
# Publishes the preview of a pull request that already has a place on the server
# and an image in the registry: its database, the migrations, the demo data and
# the app.
#   deploy.sh <n>
source "$(dirname "$0")/../lib.sh"

pr=${1:?is the number of the pull request}
: "${IMAGE:?is not set}"
ip=$(server_ip)

DATABASE_URL=$("$(dirname "$0")/neon.sh" url "$pr")
export DATABASE_URL
if [[ -n ${GITHUB_ACTIONS:-} ]]; then
  # The logs are public, and a connection error names the host.
  host=${DATABASE_URL#*@}
  echo "::add-mask::$DATABASE_URL"
  echo "::add-mask::${host%%[:/?]*}"
fi

# From the image, so the migrations are the ones of the code that follows.
docker run --rm --env DATABASE_URL "$IMAGE" node server/dist/db/migrate.js
# Only here: this is what tells it that the database is a preview's.
docker run --rm --env DATABASE_URL --env DEMO_DATA=preview "$IMAGE" node server/dist/demo/seed.js

printf "DATABASE_URL='%s'\nPUBLIC_URL=https://pr-%s-preview.%s\n" "$DATABASE_URL" "$pr" "$DOMAIN" |
  SSH_USER=previews on_server "$ip" "deploy $pr"
echo "Done: https://pr-$pr-preview.$DOMAIN"
