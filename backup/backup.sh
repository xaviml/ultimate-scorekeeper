#!/bin/sh
# Uploads a dump of DATABASE_URL to the bucket. Its settings are in .env.example.
set -eu

: "${BACKUP_S3_BUCKET:?is not set. See .env.example.}"

name="scorekeeper-$(date -u +%Y-%m-%dT%H%M%SZ).dump"
file="/tmp/$name"
trap 'rm -f "$file"' EXIT

# To a file first, so that a dump that fails halfway is never uploaded.
pg_dump --format=custom --file="$file" "$DATABASE_URL"
rclone copyto "$file" ":s3:$BACKUP_S3_BUCKET/$name"

echo "Uploaded $name"
