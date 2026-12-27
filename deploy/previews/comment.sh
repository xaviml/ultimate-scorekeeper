#!/usr/bin/env bash
# Leaves a comment about the preview on a pull request, always the same one.
#   comment.sh <n> <text>
set -euo pipefail

marker='<!-- preview -->'
comments=repos/${GITHUB_REPOSITORY:?is not set}/issues
body="$marker
$2"

id=$(gh api --paginate "$comments/$1/comments" \
  --jq ".[] | select(.user.type == \"Bot\" and (.body | startswith(\"$marker\"))) | .id" | sed -n 1p)
if [[ -n $id ]]; then
  gh api --method PATCH "$comments/comments/$id" --raw-field body="$body" --silent
else
  gh api --method POST "$comments/$1/comments" --raw-field body="$body" --silent
fi
