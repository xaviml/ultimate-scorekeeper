# Hosting

How <https://ulti-scorekeeper.app> is set up, and how to set it up again from nothing. To run your own copy on your own machine, see [self-hosting.md](self-hosting.md) instead.

```mermaid
flowchart LR
  P[Phone] -->|HTTPS| CF[Cloudflare<br/>DNS and CDN]
  CF -->|HTTPS| Caddy
  subgraph Hetzner[Hetzner Cloud, CX23 in Falkenstein]
    Caddy --> App[App and server<br/>localhost:3000]
    Caddy -.-> Previews[Up to three<br/>previews]
  end
  App --> DB[(Managed<br/>Postgres)]
  Previews -.-> Neon[(Neon project<br/>for previews)]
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

## Previews

Every pull request against `main` gets its own copy of the app at `https://pr-<n>-preview.ulti-scorekeeper.app`, with its own database. A comment on the pull request has the link.

- **They run on the production server**, at most three at once. Each one is limited to 256 MB of memory and half a processor, and production goes first for both.
- **The database** is a branch of a separate [Neon](https://neon.com) project, which has no production data. It takes nothing from the server.
- **One user and password** opens all of them.
- **Sharing a report is turned off**, because the share server is production's.
- **Pull requests from forks and from Dependabot** have no preview: their code does not get to run on the server.

### What happens to a pull request

| When                    | What                                                                                                                                             |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| It is opened or updated | It takes one of the three places, the image is built, the database branch is created if it is new, the migrations are applied and the app starts |
| There is no place left  | Nothing is created. A comment says which pull requests have the places, and the run ends well                                                    |
| It is closed or merged  | The app, the database branch and the image are deleted                                                                                           |
| Every day, at 04:23 UTC | Whatever a failed run left behind is deleted                                                                                                     |
| Something fails         | A comment links to the run, and the Preview check is red. The CI & Deploy checks are separate. It keeps its place until it closes                |

Under Actions → **Preview** → **Run workflow**, with the number of a pull request, you can:

- Try again, when it found no place.
- **Start again with a new database.** It is also what to do after editing a migration that the preview had already applied. This works once the workflow is on `main`.

A pull request with conflicts is not updated until they are solved, because the preview is of the result of merging it.

### Set them up

Until the last step, nothing is published and every run of the workflow is skipped. Only step 4 touches what production uses: it restarts Caddy, and the site is down for a few seconds.

1. **Neon.** Create a project only for the previews, apart from any other, in the server's region or near it. Then create an API key for **that project only** (organization settings → API keys → Project-scoped): a personal key would reach production's database too.
2. **The server.** With the variables of [What you need](#what-you-need), and the path of a new key, only for the previews:

   ```bash
   export PREVIEW_SSH_KEY=~/.ssh/ultiscorekeeper-previews
   deploy/previews/setup.sh
   ```

   It creates the key and a `previews` user whose only power is to run one command, `scorekeeper-preview`, and prints the password of the previews. Keep it.

3. **DNS.** This points every subdomain without a record of its own at the server. Cloudflare's certificate already covers them.

   ```bash
   deploy/cloudflare.sh previews
   ```

4. **Caddy.** It gets a wildcard certificate and starts to answer for the previews, and with a 404 for any other subdomain. A configuration with errors is refused before the restart.

   ```bash
   deploy/caddy.sh
   curl -o /dev/null -w '%{http_code}\n' https://ulti-scorekeeper.app/health         # 200
   curl -o /dev/null -w '%{http_code}\n' https://pr-1-preview.ulti-scorekeeper.app   # 401, once it has the certificate
   curl -o /dev/null -w '%{http_code}\n' https://other.ulti-scorekeeper.app          # 404
   ```

5. **GitHub.** Under Settings → Secrets and variables → Actions, add these **repository** secrets:

   | Secret                    | What it is                                     |
   | ------------------------- | ---------------------------------------------- |
   | `PREVIEW_SERVER_IP`       | The server's IP address                        |
   | `PREVIEW_SSH_PRIVATE_KEY` | The contents of `$PREVIEW_SSH_KEY`             |
   | `PREVIEW_SSH_KNOWN_HOSTS` | The contents of `$PREVIEW_SSH_KEY.known_hosts` |
   | `PREVIEW_NEON_API_KEY`    | The key of the Neon project for previews       |
   | `PREVIEW_NEON_PROJECT_ID` | Its ID, under the project's settings           |

6. **Turn them on**, with a repository **variable** in the same place: `PREVIEWS_ENABLED`, set to `true`.

The first preview fails if the server is refused its image: make the package `ultimate-scorekeeper-preview` public, as with [the app's](#github), and run the job again.

After a change in `deploy/previews/server`, run `setup.sh` again; it keeps the key and the password. For a new password, delete `/opt/caddy/previews.env` on the server and run `setup.sh` and `caddy.sh`.

### Turn them off

If production needs the server for itself, for example during a tournament:

1. Set `PREVIEWS_ENABLED` to `false`, so that no more are created.
2. Under Actions → **Preview cleanup** → **Run workflow**, tick the box to delete also those of open pull requests.

Or, on the server and without GitHub:

```bash
for n in $(scorekeeper-preview list); do scorekeeper-preview remove "$n"; done
```

### Demo data

The databases start empty. Next, in a later change:

- Made-up tournaments in the default branch of the Neon project, which every new preview copies. The option to start again with a new database already goes back to them.
- An optional scenario of its own for a pull request.

To let people in by email instead of a shared password, put [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/) in front of `*-preview.ulti-scorekeeper.app`. It needs a Zero Trust account.

## On the server

| Where                                     | What                                                                                                                          |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `/opt/ultiscorekeeper/docker-compose.yml` | A copy of `deploy/app`, with the version that is running. Replaced by every deploy                                            |
| `/opt/ultiscorekeeper/.env`               | The app's settings ([`.env.example`](../.env.example)), edited by hand. After a change, run `docker compose up -d` next to it |
| `/opt/caddy`                              | A copy of `deploy/caddy`, replaced by `caddy.sh`                                                                              |
| `/opt/caddy/previews.env`                 | Turns the previews' addresses on, with their password. Written by `previews/setup.sh`                                         |
| `/opt/previews`                           | A folder for every preview, and a copy of `deploy/previews/server`                                                            |
| `/opt/caddy/.env`                         | The Cloudflare token and the domain, replaced by `caddy.sh`. Apart from the app, which never sees the token                   |

To look around:

```bash
ssh -i "$SSH_KEY" root@<server-ip>
cd /opt/ultiscorekeeper && docker compose logs server    # or /opt/caddy, and caddy
```

## Pending

- **SSL/TLS mode.** The current token cannot change it. In Cloudflare, under SSL/TLS → Overview, choose **Full (strict)**, or give the token **Zone Settings: Edit** and run `deploy/cloudflare.sh ssl`. Cloudflare already connects to the server over HTTPS; strict makes it check the certificate too.
- **Receiving email.** Cloudflare Email Routing is not on: the token has no access to it, and the address that will receive the mail is still to be decided. In Cloudflare, under Email → Email Routing, add that address, confirm it from the message it receives, create the route and accept the DNS records Cloudflare proposes.

<!-- Preview smoke test: this line only exists to open a pull request. -->
