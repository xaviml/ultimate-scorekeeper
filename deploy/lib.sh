# Shared by the scripts in this folder. docs/hosting.md explains them.
set -euo pipefail

DOMAIN=${DOMAIN:-ulti-scorekeeper.app}
SERVER_NAME=${SERVER_NAME:-ultiscorekeeper}

fail() {
  echo "Error: $*" >&2
  exit 1
}

# api <token> <method> <url> [json]: prints the response, or stops with the
# API's own error. The token goes in through a file descriptor, because a
# command's arguments are visible to every process on the machine.
api() {
  local token=$1 method=$2 url=$3 body=${4:-} response
  response=$(curl -sS -X "$method" "$url" \
    -H @<(printf 'Authorization: %s %s\n' Bearer "$token") \
    -H 'Content-Type: application/json' ${body:+--data "$body"}) || fail "$method $url"
  if jq -e '.error // (.success == false)' <<<"$response" >/dev/null; then
    fail "$method $url: $(jq -c '.error // .errors' <<<"$response")"
  fi
  printf '%s\n' "$response"
}

hetzner() {
  api "${HETZNER_API_TOKEN:?is not set}" "$1" "https://api.hetzner.cloud/v1/$2" "${3:-}"
}

cloudflare() {
  api "${CLOUDFLARE_API_TOKEN:?is not set}" "$1" "https://api.cloudflare.com/client/v4/$2" "${3:-}"
}

# The server's address is not in the repository: it is looked up by name, or
# given in SERVER_IP.
server_ip() {
  local ip=${SERVER_IP:-}
  if [[ -z $ip ]]; then
    ip=$(hetzner GET "servers?name=$SERVER_NAME" | jq -r '.servers[0].public_net.ipv4.ip // empty')
  fi
  [[ -n $ip ]] || fail "there is no server called $SERVER_NAME"
  echo "$ip"
}

# on_server <ip> <command...>, as root unless SSH_USER says otherwise. The
# server's own key is remembered next to ours the first time, and checked from
# then on. SSH_HOST_KEY_CHECKING=yes refuses a server that is not already there.
on_server() {
  local ip=$1
  shift
  ssh -i "${SSH_KEY:?is not set}" -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=10 \
    -o StrictHostKeyChecking="${SSH_HOST_KEY_CHECKING:-accept-new}" -o UserKnownHostsFile="$SSH_KEY.known_hosts" \
    "${SSH_USER:-root}@$ip" "$@"
}
