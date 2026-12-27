# Hosting

How <https://ulti-scorekeeper.app> is set up, and how to set it up again from nothing. To run your own copy on your own machine, see [self-hosting.md](self-hosting.md) instead.

```mermaid
flowchart LR
  P[Phone] -->|HTTPS| CF[Cloudflare<br/>DNS and CDN]
  CF -->|HTTPS| Caddy
  subgraph Hetzner[Hetzner Cloud, CX23 in Falkenstein]
    Caddy --> App[App and server<br/>localhost:3000] --> DB[(Postgres)]
  end
```

- **The server** runs Ubuntu 24.04 and Docker. Its firewall only lets in SSH, HTTP and HTTPS, and SSH only accepts our key.
- **The app** is the root's `docker-compose.yml`, unchanged, on the code in `main`. Its data is in the Postgres that compose runs, for now without backups.
- **Caddy** has its own folder and compose file (`deploy/caddy`). It gets its certificates from Let's Encrypt by adding a DNS record through Cloudflare, because Cloudflare's proxy is in front of the server.
- **`www`** redirects to the domain without it.

## What you need

- `bash`, `curl`, `jq` and `ssh`.
- The domain as an active zone in Cloudflare.
- These variables. None of the values are in the repository:

| Variable               | What it is                                                                                                                                             |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `HETZNER_API_TOKEN`    | A token with read and write access to the Hetzner Cloud project                                                                                        |
| `CLOUDFLARE_API_TOKEN` | A token for this zone only, with **Zone: Read** and **DNS: Edit**. Caddy uses it on the server. `cloudflare.sh ssl` also needs **Zone Settings: Edit** |
| `SSH_KEY`              | The path of the server's private key, outside the repository. It is created if it does not exist                                                       |

The server's IP address is not in the repository either: the scripts look it up in Hetzner by the server's name. `SERVER_IP=<server-ip>` skips the lookup.

## Set it up

```bash
deploy/create-server.sh      # SSH key, firewall and server, with Docker
deploy/cloudflare.sh dns     # the domain and www, through Cloudflare's proxy
deploy/cloudflare.sh ssl     # SSL/TLS mode: Full (strict)
deploy/deploy.sh             # the app and Caddy
curl https://ulti-scorekeeper.app/health    # {"status":"ok"}
```

All of them can be run again: they keep what exists and correct what differs. The first deploy takes about eight minutes, most of it building Caddy, and the certificates are ready a few seconds after it ends. Until then Cloudflare answers with error 525.

## Deploy a new version

```bash
deploy/deploy.sh
```

It puts what is on `main` on the server. It takes one or two minutes, and the app is down for a few seconds at the end. Deploying on every merge is a [later step](architecture.md#cicd).

## On the server

| Where                       | What                                                                                                          |
| --------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `/opt/ultiscorekeeper`      | A clone of the repository                                                                                     |
| `/opt/ultiscorekeeper/.env` | The app's settings ([`.env.example`](../.env.example)). Created once, then edited by hand                     |
| `/opt/caddy`                | A copy of `deploy/caddy`, replaced by every deploy                                                            |
| `/opt/caddy/.env`           | The Cloudflare token and the domain, replaced by every deploy. Apart from the app, which never sees the token |

To look around:

```bash
ssh -i "$SSH_KEY" root@<server-ip>
cd /opt/ultiscorekeeper && docker compose logs server    # or /opt/caddy, and caddy
```

## Pending

- **SSL/TLS mode.** The current token cannot change it. In Cloudflare, under SSL/TLS → Overview, choose **Full (strict)**, or give the token **Zone Settings: Edit** and run `deploy/cloudflare.sh ssl`. Cloudflare already connects to the server over HTTPS; strict makes it check the certificate too.
- **Receiving email.** Cloudflare Email Routing is not on: the token has no access to it, and the address that will receive the mail is still to be decided. In Cloudflare, under Email → Email Routing, add that address, confirm it from the message it receives, create the route and accept the DNS records Cloudflare proposes.
