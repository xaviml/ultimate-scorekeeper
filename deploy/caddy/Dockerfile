# Caddy with the plugin that proves to Let's Encrypt, through Cloudflare's DNS,
# that the domain is ours.
FROM caddy:2.11.9-builder AS build
RUN xcaddy build v2.11.9 --with github.com/caddy-dns/cloudflare@v0.2.4

FROM caddy:2.11.9
COPY --from=build /usr/bin/caddy /usr/bin/caddy
COPY Caddyfile /etc/caddy/Caddyfile
COPY previews /etc/caddy/previews
