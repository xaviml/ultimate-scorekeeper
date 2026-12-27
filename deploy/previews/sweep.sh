#!/usr/bin/env bash
# Deletes the previews of the pull requests that are no longer open: the app on
# the server, the database branch and the image.
#   sweep.sh         when one closes, and every day for what was left behind
#   sweep.sh --all   also those of open pull requests, to free the server
source "$(dirname "$0")/../lib.sh"

here=$(dirname "$0")
: "${GITHUB_REPOSITORY:?is not set}"
packages=users/${GITHUB_REPOSITORY%/*}/packages/container/${GITHUB_REPOSITORY#*/}-preview/versions
ip=$(server_ip)
export SSH_USER=previews

# Every list comes before asking which pull requests are open, so a preview
# created meanwhile is not taken for a leftover.
running=$(on_server "$ip" list)
databases=$("$here/neon.sh" list)
# One line per version of the image: its id and, unless a newer push replaced
# it, its tag. There is no package at all until the first preview.
images=$(gh api --paginate "$packages" --jq '.[] | "\(.id) \(.metadata.container.tags[0] // "")"') || {
  echo '::warning::Could not list the images of the previews'
  images=
}

closed=' '
for pr in $(printf '%s\n' "$running" "$databases" "$(sed -n 's/.* pr-//p' <<<"$images")" | sort -nu); do
  if [[ ${1:-} != --all ]]; then
    state=$(gh pr view "$pr" --repo "$GITHUB_REPOSITORY" --json state --jq .state)
    [[ $state != OPEN ]] || continue
  fi
  closed+="$pr "
  on_server "$ip" "remove $pr"
  "$here/neon.sh" delete "$pr"
  if grep -qx "$pr" <<<"$running"; then
    "$here/comment.sh" "$pr" 'The preview and its database have been deleted.'
  fi
  echo "Deleted the preview of #$pr"
done

while read -r id tag; do
  [[ -n $id ]] || continue
  if [[ -z $tag || $closed == *" ${tag#pr-} "* ]]; then
    # GitHub keeps the last tagged version of a package. The next preview
    # replaces it.
    gh api --method DELETE "$packages/$id" --silent || echo "Image $id was not deleted"
  fi
done <<<"$images"
