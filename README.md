# Ultimate Scorekeeper

A Progressive Web App for keeping score at Ultimate Frisbee games — designed for **scorekeepers who don't necessarily know the sport**. A persistent assistance bar tells the scorekeeper exactly what to say and which hand signal to use at every stage of the game, so no prior Ultimate experience is needed to run a match.

Works on any device with a browser, installs to the home screen, and keeps working without an internet connection.

**Use it at [ulti-scorekeeper.app](https://ulti-scorekeeper.app/).**

## Features

- **Guided scorekeeping**: step-by-step prompts with hand-signal pictures, so the scorekeeper always knows what to announce and when.
- **Easy setup**: configure divisions, team names and colors, gender-ratio rules, coin-toss results, target scores, time limits, cap rules, timeouts and break durations.
- **Simple scoreboard**: big tap zones to score (tap = +1, long-press = undo), live clocks for the game and for the pull/timeout/half-time, and quick access to timeouts, injuries, spirit-of-the-game pauses and half-time.
- **Built-in safeguards**: prevents scoring at the wrong moment, keeps scores from going negative, and undo restores everything correctly.
- **Audio alerts**: whistle sounds mark pull time milestones, timeout endings and caps.
- **Post-game report**: final score, game stats and a full event history, ready to copy and share.
- **Multiple languages**: available in English, Spanish and Catalan, matching the device's language automatically.

## Run your own

`docker compose up` runs the app and its server on any machine with Docker. See [docs/self-hosting.md](docs/self-hosting.md).

## Development

Needs Node.js 26 or later and [pnpm](https://pnpm.io/installation).

```bash
pnpm install
pnpm dev      # app on http://localhost:5173, server on http://localhost:3000
pnpm test
pnpm lint
pnpm build    # production build in apps/web/dist/ and apps/server/dist/
```

The app works without the server. The server needs Postgres, which Docker can run:

```bash
cp .env.example .env
docker compose up -d --wait postgres
pnpm db:migrate    # creates the tables, and applies new migrations later
```

To try signing in as an organizer, run a mail server that keeps what it is sent, on <http://localhost:8025>:

```bash
docker run --rm -p 1025:1025 -p 8025:8025 axllent/mailpit
```

In `.env`, set `PUBLIC_URL=http://localhost:5173`, `AUTH_SECRET` to any text of 32 characters or more, `SMTP_HOST=localhost`, `SMTP_PORT=1025` and `SMTP_FROM=scorekeeper@example.com`. Then start with `VITE_TOURNAMENTS=true pnpm dev` and open "Organize a tournament" in the menu.

Instead of Docker, `DATABASE_URL` in `.env` can be the connection URL of any other Postgres. Never develop against production data.

To change the database, edit `apps/server/src/db/schema.ts`, run `pnpm db:generate --name what_changes` and commit the migration it writes.

The repository is a pnpm workspace: the app lives in [`apps/web`](apps/web), the game rules and the report calculation in [`packages/core`](packages/core), the tournament mode server in [`apps/server`](apps/server), the API types and validation it shares with the app in [`packages/contracts`](packages/contracts), and the server that stores shared reports in [`worker`](worker). Run the commands above from the root.

In VS Code, open the root as a single folder: `.vscode/` holds the shared settings and recommends the extensions to install.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Copyright (C) 2026 Xavi Moreno.

Ultimate Scorekeeper is free software: you can redistribute it and/or modify it under the terms of the [GNU Affero General Public License](LICENSE) as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version (`AGPL-3.0-or-later`). It comes without any warranty.

If you modify it and let others use it over a network, you must offer those users the source code of your modified version.

Versions published under the MIT license before this change remain available under MIT.
