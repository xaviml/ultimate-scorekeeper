# Self-hosting

Run your own Ultimate Scorekeeper on any machine with [Docker](https://docs.docker.com/engine/install/) and Docker Compose 2.24 or later. One container serves the app and its server, and another runs Postgres.

The server is for [tournament mode](tournament-mode.md), which is still being tried out, so the app hides it unless you [turn it on](#organizers-accounts). With it, organizers create tournaments with divisions, teams and rosters, share scorekeeper links, prepare games, follow them live and publish a public page. Local games work in full without it and stay on each phone, as in the public app.

## Start it

```bash
git clone https://github.com/xaviml/ultimate-scorekeeper.git
cd ultimate-scorekeeper
cp .env.example .env
docker compose up -d --wait
```

The app is now on <http://localhost:3000>, on that machine only. The first start builds the image, which needs about 2 GB of memory. The database's tables are created and updated by themselves at every start.

All the settings are in `.env`, each explained in [`.env.example`](../.env.example). After changing one, run `docker compose up -d --build`.

## Open it to others

Phones need HTTPS to install the app and to use it offline, so put a reverse proxy in front. With [Caddy](https://caddyserver.com/docs/install) on the same machine and a domain that points to it, this is the whole `Caddyfile`, certificates included:

```
scorekeeper.example.com {
	encode
	reverse_proxy localhost:3000
}
```

### Live updates

The live panel and the public page are fed by server-sent events: responses under `/api` that stay open and bring each change as it happens. The Caddy above passes them on as they are, `encode` included. Another proxy has to do the same:

- **Do not buffer or cache them.** They are sent with `Cache-Control: no-cache, no-transform` and `X-Accel-Buffering: no`, which is enough for nginx.
- **Let them stay open.** A quiet one still gets a message every 15 seconds, so the proxy's idle timeout has to be longer than that.

## Shared reports

When someone shares a report as a link, the app stores that game on a share server. Unless you change it, that is the public app's, not yours. `VITE_SHARE_API_URL` in `.env` points the app at [your own](../worker/README.md), or turns sharing off if you leave it empty (`VITE_SHARE_API_URL=`).

## Organizers' accounts

Optional: only [tournament mode](tournament-mode.md) needs them. Scoring games never needs an account. In `.env`:

1. Set `PUBLIC_URL` to the address people open, and `AUTH_SECRET` to a long random text (`openssl rand -base64 32`). Changing the secret later signs everyone out. Scorekeeper links already shared go on working, but can no longer be shown to organizers: to share one again they have to replace it, which switches the old one off. A phone that was scoring with the old one keeps what it records, and sends it once the new link is opened on it.
2. Fill in the `SMTP_*` settings with those of any email provider, to send the sign-in codes and the invitations to other organizers. So that they do not end up in spam, the provider will ask you to add SPF and DKIM records to your domain; add a DMARC one too. [hosting.md](hosting.md#email) has an example.
3. Optionally, for signing in with Google, create an OAuth client of type "Web application" in the [Google Cloud console](https://console.cloud.google.com/auth/clients), with `<PUBLIC_URL>/api/auth/callback/google` as its authorized redirect URI, and set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Without them, only the code by email is offered.
4. Set `VITE_TOURNAMENTS=true` to show "Organize a tournament" in the app's menu, and run `docker compose up -d --build`. Tournament mode is still being tried out: without this setting the app hides all of it, scorekeeper links and public pages included.

`docker compose logs server` says which ways to sign in are on. If the reverse proxy is not the Caddy above, it has to replace the `X-Forwarded-For` header with the visitor's address: attempts to sign in, and requests made with scorekeeper links, are limited by address.

## Personal data

Local games never reach your database, and shared reports go to the [share server](#shared-reports). Tournament mode does store personal data there, and so in the backups:

- Organizers' names and email addresses, and the addresses invited to organize that have not accepted yet. Organizers can delete their own account from the app; the backups made before still have it.
- Team rosters: players' names, numbers and gender.
- The names scorekeepers enter, which only organizers see.
- The events of tournament games. They carry the players' names when the division records who scored or who turned the disc over, and the public page shows them. Changing a roster does not take a name out of games already started; deleting the game does.
- IP addresses, to limit signing in and the use of scorekeeper links, and with each organizer's session, along with their browser.

## Use another Postgres

Set `DOCKER_DATABASE_URL` in `.env` to the connection URL of a database elsewhere:

```
DOCKER_DATABASE_URL=postgresql://user:password@db.example.com/scorekeeper?sslmode=verify-full
```

It has to be a direct address, or a pooler in session mode: [live updates](architecture.md#live-updates) do not work through one in transaction mode. The server and the backups then use that one, and the Postgres container still runs, unused. `DATABASE_URL` is a different setting, only for developing the app outside Docker: compose ignores it. The database may not be newer than Postgres 18, or the backups fail.

## Backups

An optional container dumps the database every night at 03:00 UTC and uploads it to any S3-compatible object storage.

1. Create a private bucket, and a key that can read and write in it.
2. In `.env`, uncomment `COMPOSE_PROFILES=backup` and fill in the `BACKUP_S3_*` settings.
3. Start it, and make a first backup to check the settings:

   ```bash
   docker compose up -d --build
   docker compose run --rm backup backup
   ```

It prints `Uploaded scorekeeper-<date>.dump`. The nightly ones are in `docker compose logs backup`.

Old backups are never deleted. To keep only the recent ones, give the bucket a lifecycle rule that expires them.

To restore one, download it from the bucket. This **replaces** what is in the database:

```bash
docker compose stop server
docker compose exec -T postgres pg_restore -U scorekeeper -d scorekeeper --clean --if-exists --no-owner < scorekeeper-<date>.dump
docker compose up -d
```

## Update

```bash
git pull
docker compose up -d --build
```

The data is in a Docker volume and survives updates and `docker compose down`. `docker compose down --volumes` deletes it.

## License

Running an unmodified copy requires nothing. If you modify it and let others use it over a network, the [AGPL](../LICENSE) requires you to offer them your modified source code.
