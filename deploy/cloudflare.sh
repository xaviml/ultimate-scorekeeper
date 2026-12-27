#!/usr/bin/env bash
# Points the domain at the server, through Cloudflare's proxy.
#   cloudflare.sh dns        the addresses of the domain and of www
#   cloudflare.sh previews   the addresses of the previews (every other subdomain)
#   cloudflare.sh ssl        HTTPS to the server too, with its certificate checked
source "$(dirname "$0")/lib.sh"

zone=$(cloudflare GET "zones?name=$DOMAIN" | jq -r '.result[0].id // empty')
[[ -n $zone ]] || fail "the token cannot see the zone $DOMAIN"

point() {
  local name=$1 ip=$2 record id
  record=$(jq -n --arg name "$name" --arg ip "$ip" \
    '{type: "A", name: $name, content: $ip, proxied: true, ttl: 1}')
  id=$(cloudflare GET "zones/$zone/dns_records?type=A&name=$name" | jq -r '.result[0].id // empty')
  if [[ -n $id ]]; then
    cloudflare PUT "zones/$zone/dns_records/$id" "$record" >/dev/null
  else
    cloudflare POST "zones/$zone/dns_records" "$record" >/dev/null
  fi
  echo "$name points at the server, through Cloudflare"
}

case ${1:-} in
  dns)
    ip=$(server_ip)
    point "$DOMAIN" "$ip"
    point "www.$DOMAIN" "$ip"
    ;;
  previews)
    ip=$(server_ip)
    point "*.$DOMAIN" "$ip"
    ;;
  ssl)
    cloudflare PATCH "zones/$zone/settings/ssl" '{"value": "strict"}' >/dev/null
    echo 'SSL/TLS mode: Full (strict)'
    ;;
  *) fail 'usage: cloudflare.sh dns|previews|ssl' ;;
esac
