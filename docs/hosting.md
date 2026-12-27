# Hosting

How <https://ulti-scorekeeper.app> is set up, and how to set it up again from nothing. To run your own copy on your own machine, see [self-hosting.md](self-hosting.md) instead.

```mermaid
flowchart LR
  P[Phone] -->|HTTPS| CF[Cloudflare<br/>DNS and CDN]
  CF -->|HTTPS| Caddy
  subgraph Hetzner[Hetzner Cloud, CX23 in Falkenstein]
    Caddy --> App[App and server<br/>localhost:3000]
  end
  App --> DB[(Managed<br/>Postgres)]
```

- **The server** runs Ubuntu 24.04 and Docker. Its firewall only lets in SSH, HTTP and HTTPS, and SSH only accepts our key.
- **The app** is one Docker image with the app and the server, which GitHub Actions builds from `main`. It has its own folder and compose file (`deploy/app`), and keeps its data in a managed Postgres database.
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
deploy/caddy.sh              # HTTPS; it takes several minutes, building Caddy
```

All of them can be run again: they keep what exists and correct what differs.

Then create the app's settings on the server, in `/opt/ultiscorekeeper/.env`, readable only by root:

```bash
ssh -i "$SSH_KEY" root@<server-ip>
mkdir -p /opt/ultiscorekeeper && cd /opt/ultiscorekeeper
touch .env && chmod 600 .env && nano .env
```

```
PUBLIC_URL=https://ulti-scorekeeper.app
DATABASE_URL=postgresql://user:password@db.example.com/scorekeeper?sslmode=verify-full
```

`DATABASE_URL` is the database's direct address, **without** connection pooling: a pooled one does not support `LISTEN`, which [live updates](architecture.md#decisions) will need.

### GitHub

In the repository, under Settings → Environments, create one called `production`. Under **Deployment branches and tags**, allow only `main`, so that no other branch can read its secrets. Add these environment secrets:

| Secret            | What it is                                                                                                             |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`    | The same address as in the server's `.env`, to apply the migrations                                                    |
| `SERVER_IP`       | The server's IP address                                                                                                |
| `SSH_PRIVATE_KEY` | The contents of the file in `$SSH_KEY`                                                                                 |
| `SSH_KNOWN_HOSTS` | The contents of `$SSH_KEY.known_hosts`, which the scripts write next to the key. It proves the server is the right one |

The first merge to `main` after that deploys the app. If the server is refused the image, the package is private: open it from the repository's page, and under Package settings → Change visibility make it public. Then run the failed job again.

```bash
curl https://ulti-scorekeeper.app/health    # {"status":"ok"}
```

## Deploy a new version

Merge to `main`. [The workflow](../.github/workflows/deploy.yml) then:

1. Runs lint, the tests and the build.
2. Builds the image and pushes it to GitHub Container Registry, tagged with the commit.
3. Applies the pending migrations to the database.
4. Runs `deploy/deploy.sh`, which downloads the image on the server and restarts the app. It is down for a few seconds.

If a step fails, the ones after it do not run, and until the restart the previous version keeps running. The migrations are applied while that version is still in use, so they must not break it: remove a column in a later merge than the code that used it.

To deploy `main` without a merge, open the workflow under Actions, choose **Run workflow** and leave the branch on `main`. On any other branch it only runs the checks.

If several merges arrive at once, only the last one waiting is deployed, which includes the others.

To go back to an earlier version, give the script the full hash of its commit on `main`. This does not undo migrations, and the next merge deploys `main` again:

```bash
deploy/deploy.sh <commit>
```

Changes to `deploy/caddy` are not deployed by the workflow, because GitHub does not have the Cloudflare token. Run `deploy/caddy.sh` after merging them.

## On the server

| Where                                     | What                                                                                                                          |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `/opt/ultiscorekeeper/docker-compose.yml` | A copy of `deploy/app`, with the version that is running. Replaced by every deploy                                            |
| `/opt/ultiscorekeeper/.env`               | The app's settings ([`.env.example`](../.env.example)), edited by hand. After a change, run `docker compose up -d` next to it |
| `/opt/caddy`                              | A copy of `deploy/caddy`, replaced by `caddy.sh`                                                                              |
| `/opt/caddy/.env`                         | The Cloudflare token and the domain, replaced by `caddy.sh`. Apart from the app, which never sees the token                   |

To look around:

```bash
ssh -i "$SSH_KEY" root@<server-ip>
cd /opt/ultiscorekeeper && docker compose logs server    # or /opt/caddy, and caddy
```

## Pending

- **SSL/TLS mode.** The current token cannot change it. In Cloudflare, under SSL/TLS → Overview, choose **Full (strict)**, or give the token **Zone Settings: Edit** and run `deploy/cloudflare.sh ssl`. Cloudflare already connects to the server over HTTPS; strict makes it check the certificate too.
- **Receiving email.** Cloudflare Email Routing is not on: the token has no access to it, and the address that will receive the mail is still to be decided. In Cloudflare, under Email → Email Routing, add that address, confirm it from the message it receives, create the route and accept the DNS records Cloudflare proposes.
