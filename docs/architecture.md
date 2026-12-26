# Architecture

This is the **target** architecture for tournament mode. Only the workspace with `apps/web` and `packages/core` exists so far: today the app is a static PWA on GitHub Pages, plus a small Cloudflare Worker (`worker/`) that stores shared reports.

- What tournament mode does, for whom and in which phases: [tournament-mode.md](tournament-mode.md).
- How the current app works: [CLAUDE.md](../CLAUDE.md). If this document and the code disagree about the current app, the code is right.

## Overview

One stateless server of our own serves the PWA, the API and the live updates. All data lives in Postgres. Everything is TypeScript, and the phone, the server and the public page share the same game logic.

```mermaid
flowchart LR
  S[Scorekeeper's phone] --> CF
  O[Organizer] --> CF
  P[Public] --> CF
  CF[Cloudflare<br/>DNS and CDN] --> Caddy
  subgraph Hetzner
    Caddy[Caddy<br/>HTTPS] --> App[Node + Hono<br/>PWA, API, SSE]
  end
  App --> DB[(Postgres<br/>Neon)]
```

Because the server keeps no data, it can be replaced or multiplied at any time. If a machine dies, we create another and deploy the same image.

**Local use does not depend on any of this.** A standalone game still needs no account, no server and no connection.

## Decisions

| Topic               | Decision                                                                                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repository          | One monorepo with pnpm workspaces                                                                                                                 |
| Language            | TypeScript everywhere                                                                                                                             |
| Frontend            | React + Vite, the current PWA                                                                                                                     |
| Server              | Node + Hono, stateless, so instances can be added                                                                                                 |
| Live updates        | Server-Sent Events (SSE). Between instances, Postgres `LISTEN/NOTIFY`; Redis only if it is ever needed                                            |
| Database            | Postgres on Neon (Frankfurt), with Drizzle ORM and versioned migrations                                                                           |
| Login               | Organizers only, with Better Auth: Google or an email link, no passwords. Passkeys later. The session is an `httpOnly` cookie                     |
| Links without login | Random tokens, stored as hashes, revocable and rate limited                                                                                       |
| Hosting             | Hetzner Cloud (CX23, about €6/month) for web and API together, Caddy in front for HTTPS, Cloudflare as CDN                                        |
| Domain              | Registered at Cloudflare. The app at the root, previews at `pr-<n>.preview.<domain>`                                                              |
| Email               | Receiving: Cloudflare Email Routing. Sending: a transactional provider over SMTP, with SPF, DKIM and DMARC                                        |
| License             | AGPL-3.0-or-later for the whole repository. The change from MIT is a separate step of phase 0; versions already published under MIT stay under it |

## Repository layout

```
ultimate-scorekeeper/
├─ apps/
│  ├─ web/          the PWA (today's app)
│  └─ server/       Hono API, login and live updates
├─ packages/
│  ├─ core/         rules, events, report calculation; no React, no server
│  └─ contracts/    API types and validation, shared
├─ worker/          today's share server (Cloudflare), while it is in use
├─ docs/
├─ docker-compose.yml
├─ .env.example
└─ pnpm-workspace.yaml
```

`core` depends on nothing. It returns data, never text: wording and translations belong to the app that shows them. `web` and `server` depend on `core` and `contracts`. pnpm stops a package from importing anything it does not declare.

## A game is a list of events

This is the central decision of tournament mode. A game is its configuration plus an ordered list of events that only grows. The score, the clocks and the report are calculated from that list by the same code (`packages/core`) on the phone, on the server and on the public page.

- Each event carries an id generated on the client, its order within the game, its timestamp and the control number (see [Game control](#game-control)).
- Sending the same event twice has no effect.
- Undoing and editing are new events that cancel or correct earlier ones. A stored event is never modified.
- The server stores and distributes events, and checks that the device sending them has control of the game.
- No derived number (score, holds, breaks) is stored as the source of truth. At most, it is cached.

### Starting point in today's code

The reducer is already pure and the report is already calculated from the game state, which fits this model. Phase 1 has to settle:

- **What an event is.** The natural candidate is the reducer's actions with a timestamp, except `TICK`, which can be reconstructed from the timestamps. This still has to be designed and tested.
- **Undo.** Today it is a stack of `GoalSnapshot`s. It becomes an event that cancels an earlier one, and what the user sees must be identical.
- **Compatibility.** Match history on the phone and `#/s/<id>` links store the full game state. They must still open.

## Game control

Only one device scores a game at a time. For each game, the server stores which device has control and a **control number** that goes up at every handover.

1. Every event carries the control number its device had when the event was created.
2. The server rejects events carrying an old number.
3. The previous device learns about the handover through the same live connection the public uses.

A device that loses its connection keeps scoring and queues its events:

- **It still has control when it reconnects:** the queue is sent in order and the live view catches up.
- **Someone else took control meanwhile:** the queue is not uploaded. The phone lists what was not sent, so it can be passed on to whoever has control.

[tournament-mode.md](tournament-mode.md#connection-and-game-control) describes the same rules as the user sees them.

## Data model

| Entity               | Main fields                                                                                                         | Notes                                                                     |
| -------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Organizer            | id, email, name                                                                                                     | Better Auth account                                                       |
| Tournament           | id, name, dates, venue, public slug                                                                                 | Can have several organizers                                               |
| Tournament organizer | tournament, organizer                                                                                               | Many to many; invitations by email                                        |
| Division             | id, tournament, name, rules, water break enabled                                                                    | The rules are today's game configuration. A change only affects new games |
| Team                 | id, division, name, color                                                                                           | Belongs to a single division                                              |
| Player               | id, team, name, number, gender                                                                                      | The roster is optional                                                    |
| Scorekeeper link     | token (stored as a hash), division or game, revoked                                                                 | One per division, one per preconfigured game and one per started game     |
| Game                 | id, tournament, division, teams, game colors, field, start time, type, streaming link, status, starting scorekeeper | Preconfigured by an organizer or created by a scorekeeper                 |
| Control              | game, device, control number                                                                                        | Who is scoring now                                                        |
| Event                | id, game, order, timestamp, control number, type, data                                                              | Append-only, organizer corrections included                               |

One server hosts many tournaments at once, so every table with tournament data carries `tournamentId`, and queries and permissions filter by it.

## Scaling

- One deployment hosts many tournaments. There is no server per tournament.
- To grow: first a larger Hetzner plan (CX33), then more instances behind a load balancer.
- Finished games only change when an organizer corrects them, so they are served from Cloudflare's cache.
- When an event arrives, the server serializes it once and sends that same text to every viewer.
- A load test before the first large tournament decides the server size.

## Local development

- `pnpm dev` at the root starts web and server together. Vite proxies `/api` to the local server, so local works like production: same origin, same cookies.
- Postgres runs locally with `docker compose`, or on a Neon branch of your own. Never develop against production data.
- Unfinished tournament screens stay behind the `VITE_TOURNAMENTS` flag, so `main` can always be deployed.

## CI/CD

GitHub Actions does everything; nothing is deployed by hand.

**On every merge to `main`:**

1. Lint and test every package.
2. Build one Docker image with the PWA and the server.
3. Push it to GitHub Container Registry.
4. Run the database migrations on Neon.
5. Deploy to Hetzner over SSH and restart the container.

**On every pull request:** a preview at `pr-<n>.preview.<domain>` with its own Neon database branch. It is updated on every push and deleted when the PR closes. Previews run on a small server separate from production.

Secrets (database URL, OAuth, SMTP, SSH key) live in GitHub environment secrets and in the server's `.env`, never in the repository.

## Self-hosting

Anyone can run their own instance on any machine:

- `docker compose up` starts the server and Postgres, with an optional container for nightly backups (`pg_dump`) to object storage.
- All configuration is in `.env`, documented in `.env.example`: database URL, public URL, SMTP and, optionally, Google keys. Without Google keys, organizers sign in by email link only.
- Under the AGPL, running an unmodified copy requires nothing. Anyone who modifies it and offers it to others over a network must publish their modified code. The app will link to its source from the About dialog.

## Rejected alternatives

The main criteria were that anyone can run their own server with `docker compose`, without depending on one provider, and that live updates are reliable. Do not reopen these without a new reason.

| Alternative                                             | Why not                                                                                                                                           |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| AWS Amplify Gen 2 (AppSync, DynamoDB, Cognito, Lambda)  | Ties the project to AWS, self-hosting included; spreads the logic across resolvers and Lambdas; variable cost                                     |
| The new Amplify (November 2026, Postgres + Better Auth) | No documented live updates; the free plan pauses idle backends after 7 days and limits compute and backends; no Frankfurt region; very recent     |
| Fly.io                                                  | Shared CPU is throttled after long bursts, and a tournament day is one. Still the fallback if we stop wanting to manage a server                  |
| SQLite + Litestream                                     | Simpler, but limits us to one server instance                                                                                                     |
| Supabase                                                | Heavy to self-host                                                                                                                                |
| PocketBase                                              | Written in Go, which breaks the shared TypeScript logic                                                                                           |
| Firebase                                                | Neither open source nor self-hostable                                                                                                             |
| Flutter                                                 | Live updates do not depend on the framework; Flutter web loads more slowly just when a volunteer opens a link in a hurry; it would mean a rewrite |
| GitHub Pages for the web app                            | One site per repository, no PR previews; splitting app and API complicates cookies and CORS                                                       |
| Keeping the MIT license                                 | Would let someone offer a modified server as a closed service                                                                                     |

## Open questions

- **Domain name:** still to be chosen and registered.
- **Event format:** reducer actions with a timestamp, or something else.
- **Today's share server:** keep it for local games, or fold it into the new server.
- **Routes:** keep hash routes (`#/...`), or move to real paths once our own server serves the web app.
- **Transactional email provider:** Brevo or Scaleway.
