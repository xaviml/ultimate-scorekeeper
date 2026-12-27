#!/usr/bin/env bash
# Creates the server on Hetzner Cloud, with its SSH key and its firewall, and
# waits until it has Docker. What already exists is kept, so it can be run again.
source "$(dirname "$0")/lib.sh"

SERVER_TYPE=${SERVER_TYPE:-cx23}
LOCATION=${LOCATION:-fsn1}
: "${SSH_KEY:?is not set}"

if [[ ! -f $SSH_KEY ]]; then
  (umask 077 && mkdir -p "$(dirname "$SSH_KEY")")
  ssh-keygen -q -t ed25519 -N '' -C "$SERVER_NAME" -f "$SSH_KEY"
  echo "SSH key created in $SSH_KEY"
fi

key_id=$(hetzner GET "ssh_keys?name=$SERVER_NAME" | jq -r '.ssh_keys[0].id // empty')
if [[ -z $key_id ]]; then
  key_id=$(hetzner POST ssh_keys "$(jq -n --arg name "$SERVER_NAME" --arg key "$(ssh-keygen -y -f "$SSH_KEY")" \
    '{name: $name, public_key: $key}')" | jq -r .ssh_key.id)
fi

rules=$(jq -n '[["22", "SSH"], ["80", "HTTP"], ["443", "HTTPS"]] | map({
  direction: "in", protocol: "tcp", port: .[0], description: .[1], source_ips: ["0.0.0.0/0", "::/0"]
})')
firewall_id=$(hetzner GET "firewalls?name=$SERVER_NAME" | jq -r '.firewalls[0].id // empty')
if [[ -z $firewall_id ]]; then
  firewall_id=$(hetzner POST firewalls "$(jq -n --arg name "$SERVER_NAME" --argjson rules "$rules" \
    '{name: $name, rules: $rules}')" | jq -r .firewall.id)
else
  hetzner POST "firewalls/$firewall_id/actions/set_rules" "{\"rules\": $rules}" >/dev/null
fi
echo 'Firewall ready: only 22, 80 and 443 are open'

if [[ $(hetzner GET "servers?name=$SERVER_NAME" | jq '.servers | length') == 0 ]]; then
  hetzner POST servers "$(jq -n --arg name "$SERVER_NAME" --arg type "$SERVER_TYPE" --arg location "$LOCATION" \
    --argjson key "$key_id" --argjson firewall "$firewall_id" \
    --rawfile init "$(dirname "$0")/cloud-init.yaml" \
    '{name: $name, server_type: $type, location: $location, image: "ubuntu-24.04",
      ssh_keys: [$key], firewalls: [{firewall: $firewall}], user_data: $init}')" >/dev/null
  echo "Server $SERVER_NAME created ($SERVER_TYPE, $LOCATION)"
fi

ip=$(server_ip)
echo 'Waiting for the server to install its packages…'
for _ in {1..30}; do
  on_server "$ip" true 2>/dev/null && break
  sleep 5
done
on_server "$ip" 'cloud-init status --wait && docker compose version'
