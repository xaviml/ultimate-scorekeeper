# Self-hosting

Run your own Ultimate Scorekeeper on any machine with [Docker](https://docs.docker.com/engine/install/) and Docker Compose 2.24 or later. One container serves the app and its server, and another runs Postgres.

The server is the start of [tournament mode](tournament-mode.md) and stores nothing yet. Scoring games works in full: games live on each phone, as in the public app.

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

## Shared reports

When someone shares a report as a link, the app stores that game on a share server. Unless you change it, that is the public app's, not yours. `VITE_SHARE_API_URL` in `.env` points the app at [your own](../worker/README.md), or turns sharing off if you leave it empty (`VITE_SHARE_API_URL=`).

## Use another Postgres

Set `DOCKER_DATABASE_URL` in `.env` to use a database elsewhere, such as [Neon](https://neon.com):

```
DOCKER_DATABASE_URL=postgresql://user:password@db.example.com/scorekeeper?sslmode=verify-full
```

The server and the backups then use that one, and the Postgres container still runs, unused. `DATABASE_URL` is a different setting, only for developing the app outside Docker: compose ignores it. The database may not be newer than Postgres 18, or the backups fail.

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
