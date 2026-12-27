#!/usr/bin/env bash
# The previews' databases: one Neon branch per pull request, called pr-<n>, in a
# project of their own that has no production data.
#   neon.sh url <n>      prints its connection URL, creating the branch if needed
#   neon.sh delete <n>   deletes it, if it exists
#   neon.sh list         the pull requests that have one
source "$(dirname "$0")/../lib.sh"

: "${NEON_API_KEY:?is not set}" "${NEON_PROJECT_ID:?is not set}"
project=${NEON_API_URL:-https://console.neon.tech/api/v2}/projects/$NEON_PROJECT_ID

# neon <method> <path> [json]. Neon refuses a change (423) while it is still
# working on the last one, so those are tried again.
neon() {
  local method=$1 path=$2 body=${3:-} response status
  for _ in {1..30}; do
    response=$(curl -sS -X "$method" "$project/$path" -w '\n%{http_code}' \
      -H @<(printf 'Authorization: Bearer %s\n' "$NEON_API_KEY") \
      -H 'Content-Type: application/json' ${body:+--data "$body"}) || fail "Neon: $method $path"
    status=${response##*$'\n'} response=${response%$'\n'*}
    case $status in
      2??)
        printf '%s\n' "$response"
        return
        ;;
      423) sleep 2 ;;
      *) fail "Neon: $method $path: $status $(jq -r '.message? // empty' <<<"$response" 2>/dev/null)" ;;
    esac
  done
  fail "Neon: $method $path: still busy"
}

# Waits for what a response of Neon has left running.
finish() {
  local id status
  for id in $(jq -r '.operations[]?.id' <<<"$1"); do
    for _ in {1..60}; do
      status=$(neon GET "operations/$id" | jq -r .operation.status)
      case $status in
        finished | skipped) continue 2 ;;
        failed | error | cancelled) fail "Neon: operation $id: $status" ;;
      esac
      sleep 1
    done
    fail "Neon: operation $id is taking too long"
  done
}

branch_id() {
  neon GET "branches?search=pr-$1&limit=100" | jq -r --arg name "pr-$1" '.branches[] | select(.name == $name) | .id'
}

command=${1:-} pr=${2:-}
[[ $command == list || $pr =~ ^[1-9][0-9]*$ ]] || fail 'usage: neon.sh url <n> | delete <n> | list'

case $command in
  url)
    id=$(branch_id "$pr")
    if [[ -z $id ]]; then
      # From the project's default branch, with the smallest compute. It sleeps
      # by itself when nobody uses it.
      created=$(neon POST branches "$(jq -n --arg name "pr-$pr" '{
        branch: {name: $name},
        endpoints: [{type: "read_write", autoscaling_limit_min_cu: 0.25, autoscaling_limit_max_cu: 0.25}]
      }')")
      finish "$created"
      id=$(jq -r .branch.id <<<"$created")
    fi
    database=$(neon GET "branches/$id/databases" |
      jq -r '.databases[0] | "database_name=\(.name | @uri)&role_name=\(.owner_name | @uri)"')
    # The direct address, not the pooled one, as in production.
    neon GET "connection_uri?branch_id=$id&$database&pooled=false" | jq -er .uri
    ;;
  delete)
    id=$(branch_id "$pr")
    if [[ -n $id ]]; then
      finish "$(neon DELETE "branches/$id")"
    fi
    ;;
  list)
    neon GET 'branches?limit=100' | jq -r '.branches[].name | select(test("^pr-[1-9][0-9]*$")) | ltrimstr("pr-")'
    ;;
  *) fail "unknown command: $command" ;;
esac
