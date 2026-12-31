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

`DATABASE_URL` is the database's direct address, **without** connection pooling: a pooled one does not support `LISTEN`, which [live updates](architecture.md#live-updates) need. If they get nothing but delays of half a minute and the server logs that no notification arrives, this address is the cause.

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

### Cloudflare's cache

The report of a finished tournament game can come from Cloudflare instead of the server (`/api/public/tournaments/<slug>/games/<id>/events/<n>`). Everything works without this, only with more work for the server. Cloudflare does not cache JSON unless a rule says so. In its dashboard, under the domain → Caching → Cache Rules, create one:

| Setting           | Value                                                                           |
| ----------------- | ------------------------------------------------------------------------------- |
| Custom expression | `(http.request.uri.path wildcard "/api/public/tournaments/*/games/*/events/*")` |
| Cache eligibility | Eligible for cache                                                              |
| Edge TTL          | Use cache-control header if present, bypass cache if not                        |
| Browser TTL       | Respect origin TTL                                                              |

`deploy/caddy.sh` has to have run since the `Caddyfile` leaves those addresses out of its `no-store`. The previews are never cached: their Caddy configuration still says so.

To check it, open a finished game on the public page, copy that address from the browser's network tools and ask for it twice. The second time has to say `HIT`:

```bash
curl -s -o /dev/null -D - <address> | grep -i cf-cache-status
```

A correction needs nothing: it changes the address. A copy is kept for an hour, so that is how long the events of a deleted game can still be read by someone who has their exact address. The page stops showing the game at once.

### Organizers' sign-in

Everything works without this except signing in. Add to `/opt/ultiscorekeeper/.env`, and then run `docker compose up -d` next to it:

```
AUTH_SECRET=<openssl rand -base64 32>
SMTP_HOST=<the provider's server>
SMTP_PORT=587
SMTP_USER=<user>
SMTP_PASSWORD=<password or key>
SMTP_FROM=Ultimate Scorekeeper <no-reply@mail.ulti-scorekeeper.app>
GOOGLE_CLIENT_ID=<client>
GOOGLE_CLIENT_SECRET=<secret>
```

Use port 587: Hetzner blocks outgoing 25 and 465 by default. The Google client is created as in [self-hosting.md](self-hosting.md#organizers-accounts), with `https://ulti-scorekeeper.app/api/auth/callback/google` as its redirect URI.

`deploy/caddy.sh` has to have run since the `Caddyfile` passes the visitor's address on. Before that, everyone behind the same Cloudflare server shares one limit of attempts.

#### Email

Any provider with SMTP works, with no change to the code. Register the subdomain `mail.ulti-scorekeeper.app` with it, not the domain: the domain's MX and SPF records are Cloudflare Email Routing's, and a second SPF record on the same name makes both invalid. Then add in Cloudflare, as **DNS only**, the records the provider shows:

| Record | Name                                                           | Value                                                                   |
| ------ | -------------------------------------------------------------- | ----------------------------------------------------------------------- |
| SPF    | `mail`, or the one the provider gives                          | TXT, `v=spf1 include:<provider> -all`                                   |
| DKIM   | `<selector>._domainkey.mail`                                   | TXT or CNAME, the provider's key                                        |
| DMARC  | `_dmarc.mail`                                                  | TXT, `v=DMARC1; p=none; rua=mailto:<address that receives the reports>` |
| Others | Whatever else it asks for, such as an MX or a verification TXT | The provider's                                                          |

Send a sign-in code to a Gmail address and look at "Show original": SPF, DKIM and DMARC have to say PASS. After a few weeks without failures in the reports, change `p=none` to `p=quarantine`.

If the provider can track clicks or openings, turn that off: it replaces the sign-in link with one of its own, which it can read, and adds an image to the emails.

## Deploy a new version

Merge to `main`. [The workflow](../.github/workflows/deploy.yml) then:

1. Runs lint, the tests and the build.
2. Builds the image and pushes it to GitHub Container Registry, tagged with the commit.
3. Applies the pending migrations to the database.
4. Runs `deploy/deploy.sh`, which downloads the image on the server and restarts the app. It is down for a few seconds.

Steps 2 to 4 try again a few times by themselves, because the network can fail and all of them can be repeated: a warning on the run says when that happened. An error that is not the network's fails every time, and its message is in the log.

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
- **Anyone with the link** can open them: there is no login.
- **Sharing a report is turned off**, because the share server is production's.
- **Tournament mode is shown**, with [a made-up tournament](#demo-data) at `/t/demo-cup`. Organizers cannot sign in, since a preview has none of the [settings for it](#organizers-sign-in).
- **Pull requests from forks and from Dependabot** have no preview: their code does not get to run on the server.

### What happens to a pull request

| When                    | What                                                                                                                                                                       |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| It is opened or updated | It takes one of the three places, the image is built, the database branch is created if it is new, the migrations are applied, the demo data is written and the app starts |
| There is no place left  | Nothing is created. A comment says which pull requests have the places, and the run ends well                                                                              |
| It is closed or merged  | The app, the database branch and the image are deleted                                                                                                                     |
| Every day, at 04:23 UTC | Whatever a failed run left behind is deleted                                                                                                                               |
| Something fails         | A comment links to the run, and the Preview check is red. The CI & Deploy checks are separate. It keeps its place until it closes                                          |

Under Actions → **Preview** → **Run workflow**, with the number of a pull request, you can:

- Try again, when it found no place.
- **Start again with a new database.** It is also what to do after editing a migration that the preview had already applied.

A pull request with conflicts is not updated until they are solved, because the preview is of the result of merging it.

### Set them up

Until the last step, nothing is published and every run of the workflow is skipped. Only step 4 touches what production uses: it restarts Caddy, and the site is down for a few seconds.

1. **Neon.** Create a project only for the previews, apart from any other, in the server's region or near it. Then create an API key for **that project only** (organization settings → API keys → Project-scoped): a personal key would reach production's database too.
2. **The server.** With the variables of [What you need](#what-you-need), and the path of a new key, only for the previews:

   ```bash
   export PREVIEW_SSH_KEY=~/.ssh/ultiscorekeeper-previews
   deploy/previews/setup.sh
   ```

   It creates the key and a `previews` user whose only power is to run one command, `scorekeeper-preview`.

3. **DNS.** This points every subdomain without a record of its own at the server. Cloudflare's certificate already covers them.

   ```bash
   deploy/cloudflare.sh previews
   ```

4. **Caddy.** It gets a wildcard certificate and starts to answer for the previews, and with a 404 for any other subdomain. A configuration with errors is refused before the restart.

   ```bash
   deploy/caddy.sh
   curl -o /dev/null -w '%{http_code}\n' https://ulti-scorekeeper.app/health         # 200
   curl -o /dev/null -w '%{http_code}\n' https://pr-1-preview.ulti-scorekeeper.app   # 502, once it has the certificate: that preview is not running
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

After a change in `deploy/previews/server`, run `setup.sh` again; it keeps the key and `/opt/caddy/previews.env`.

### Turn them off

If production needs the server for itself, for example during a tournament:

1. Set `PREVIEWS_ENABLED` to `false`, so that no more are created.
2. Under Actions → **Preview cleanup** → **Run workflow**, tick the box to delete also those of open pull requests.

Or, on the server and without GitHub:

```bash
for n in $(scorekeeper-preview list); do scorekeeper-preview remove "$n"; done
```

### Demo data

Every preview has one made-up tournament, Demo Cup, on its public page: `https://pr-<n>-preview.ulti-scorekeeper.app/t/demo-cup`, which the pull request's comment links to. It has three divisions with their teams and rosters, and games over several days that are over, being played, left unfinished and still to start. Some have a streaming link, which leads nowhere.

[`apps/server/src/demo`](../apps/server/src/demo) plays the games through the rules and stores them as the server stores any game. `deploy/previews/deploy.sh` runs it after the migrations, on every update of the preview. It replaces the tournament with a new one, so nothing is repeated, the days are around today again and **Start again with a new database** gives the same data. Between updates the games being played keep their clocks running, and those of tomorrow start by themselves when their time comes: run the workflow by hand for fresh ones.

It cannot reach other databases by accident:

- Only an image built with `DEMO_DATA=true` has it, which is the previews'. Production's and a self-hosted one do not.
- It refuses to run without `DEMO_DATA=preview`, which only `deploy/previews/deploy.sh` sets.
- It writes nothing in a database that has an account or any other tournament.

To let people in by email instead of a shared password, put [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/) in front of `*-preview.ulti-scorekeeper.app`. It needs a Zero Trust account.

## On the server

| Where                                     | What                                                                                                                          |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `/opt/ultiscorekeeper/docker-compose.yml` | A copy of `deploy/app`, with the version that is running. Replaced by every deploy                                            |
| `/opt/ultiscorekeeper/.env`               | The app's settings ([`.env.example`](../.env.example)), edited by hand. After a change, run `docker compose up -d` next to it |
| `/opt/caddy`                              | A copy of `deploy/caddy`, replaced by `caddy.sh`                                                                              |
| `/opt/caddy/previews.env`                 | Turns the previews' addresses on. Written by `previews/setup.sh`                                                              |
| `/opt/previews`                           | A folder for every preview, and a copy of `deploy/previews/server`                                                            |
| `/opt/caddy/.env`                         | The Cloudflare token and the domain, replaced by `caddy.sh`. Apart from the app, which never sees the token                   |

To look around:

```bash
ssh -i "$SSH_KEY" root@<server-ip>
cd /opt/ultiscorekeeper && docker compose logs server    # or /opt/caddy, and caddy
```

## Pending

- **Receiving email.** Cloudflare Email Routing is on and its DNS records are in place. What is left is to check, in Cloudflare under Email → Email Routing, that the address that receives the mail is confirmed and has an active route, and to send a test message.
