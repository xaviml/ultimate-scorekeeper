# Architecture

This is the **target** architecture for tournament mode. So far the workspace has `apps/web`, `packages/core`, and the first piece of `apps/server` and `packages/contracts`: a server that connects to Postgres, signs organizers in and keeps their tournaments, divisions, teams and rosters, with a scorekeeper link for each division and for each game prepared in advance, behind the `VITE_TOURNAMENTS` flag. A scorekeeper starts a game from a division's link, another phone can take it over, the phone sends its events as they happen ([the outbox](#sending-them-from-the-phone)), and the organizers follow the tournament's games live from its panel. Anyone with a tournament's public link can follow the same games, read-only. It runs, with the app, on <https://ulti-scorekeeper.app>; [hosting.md](hosting.md) explains how it is set up. A Docker image packages it with the app, so anyone can already [run their own](self-hosting.md). Today the app is a static PWA, plus a small Cloudflare Worker (`worker/`) that stores shared reports.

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
  App --> DB[(Postgres)]
```

Because the server keeps no data, it can be replaced or multiplied at any time. If a machine dies, we create another and deploy the same image.

**Every request and every answer goes through two things first** ([`protection.ts`](../apps/server/src/protection.ts)), whatever its route:

- **No request to the API can have a body of more than 1 MB**, or it is answered 413, so that a few huge ones cannot fill the server's memory. The app's largest are far below: a full batch of events takes about 30 KB, and the longest roster the contracts allow, 650 KB. A batch that is refused is sent again in smaller ones (see [the outbox](#sending-them-from-the-phone)).
- **Security headers on everything, the app's files included.** No other site can put the app in a frame (`Content-Security-Policy: frame-ancestors 'none'`, and `X-Frame-Options` for old browsers), where it could trick an organizer into pressing a button. `Referrer-Policy: same-origin` tells other sites nothing of the address someone comes from, since a scorekeeper link's has its token in it. `X-Content-Type-Options: nosniff` keeps browsers from guessing a file's type. The server sends them, not Caddy, so that self-hosted copies have them too. HSTS is left out, as it is for whoever owns the domain to decide, and so is a policy for scripts.

**Local use does not depend on any of this.** A standalone game still needs no account, no server and no connection.

## Decisions

| Topic               | Decision                                                                                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repository          | One monorepo with pnpm workspaces                                                                                                                 |
| Language            | TypeScript everywhere                                                                                                                             |
| Frontend            | React + Vite, the current PWA                                                                                                                     |
| Server              | Node + Hono, stateless, so instances can be added                                                                                                 |
| Live updates        | Server-Sent Events (SSE). Between instances, Postgres `LISTEN/NOTIFY`; Redis only if it is ever needed                                            |
| Database            | Any Postgres, given by its connection URL, with Drizzle ORM and versioned migrations                                                              |
| Login               | Organizers only, with Better Auth: Google or a code sent by email, no passwords. Passkeys later. The session is an `httpOnly` cookie              |
| Links without login | Random tokens, stored as hashes, revocable and rate limited                                                                                       |
| Hosting             | Hetzner Cloud (CX23, about €6/month) for web and API together, Caddy in front for HTTPS, Cloudflare as CDN                                        |
| Domain              | `ulti-scorekeeper.app`, registered at Cloudflare. The app at the root, previews at `pr-<n>-preview.<domain>`                                      |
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
│  └─ contracts/    API types and validation, events included, shared
├─ worker/          today's share server (Cloudflare), while it is in use
├─ docs/
├─ docker-compose.yml
├─ .env.example
└─ pnpm-workspace.yaml
```

`core` depends on nothing. It returns data, never text: wording and translations belong to the app that shows them. `contracts` depends on `core`, for the events. `web` and `server` depend on `core` and `contracts`. pnpm stops a package from importing anything it does not declare.

## A game is a list of events

This is the central decision of tournament mode. A game is its configuration plus an ordered list of events that only grows. The score, the clocks and the report are calculated from that list by the same code (`packages/core`) on the phone, on the server and on the public page.

- Sending the same event twice has no effect.
- Undoing and editing are new events that cancel or correct earlier ones. A stored event is never modified. Correcting a finished game is one more event too.
- The server stores and distributes events, and checks that the device sending them has control of the game.
- No derived number (score, holds, breaks) is stored as the source of truth. At most, it is cached.

### The event format

An event is one of the reducer's actions in a versioned envelope. The type and the code that reads and writes it are in [`packages/core/src/gameEvent.ts`](../packages/core/src/gameEvent.ts).

```json
{
  "v": 1,
  "id": "5b0c6a0e-…",
  "order": 42,
  "atMs": 1798279200000,
  "control": 1,
  "rules": 1,
  "action": { "type": "UNDO_GOAL", "target": "e91d2f7c-…" }
}
```

| Field     | Meaning                                                                                                                              |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `v`       | Version of this format                                                                                                               |
| `id`      | Generated on the client. The same id twice is the same event                                                                         |
| `order`   | Position in the game, from 1 and without gaps                                                                                        |
| `atMs`    | When it happened, in epoch milliseconds, on the clock of the device that recorded it                                                 |
| `control` | The control number that device held (see [Game control](#game-control))                                                              |
| `rules`   | Version of the rules it was recorded under. It goes up when a change to the reducer would turn the same events into a different game |
| `action`  | What happened. The first one is always `START_GAME`, with the whole configuration                                                    |

The game an event belongs to is not in the event: it is the list the event is in.

- **Which actions are events.** All of them except `TICK`, which the timestamps make redundant, and `BACK_TO_CONFIG`, which leaves the game for a new one instead of changing it.
- **Corrections name their target.** Undoing a goal, a turnover or a pass, saying who scored, and editing or deleting a row of the log carry the id of the event they correct, never its position in the log. If the target no longer stands, the correction does nothing.
- **An event says everything the rebuild needs.** The reducer invents nothing: ids of players added during the game and the instant of a scheduled kickoff travel in the event. Times are stored as instants and turned into text only when they are shown, so a phone in another time zone rebuilds the same game.
- **A game knows its time zone.** `START_GAME` carries the IANA zone of the phone that starts the game (`timeZone`, e.g. `Australia/Sydney`). No rule reads it: it is there so that a game's times can be shown as the tournament schedule has them. A reader whose clock says something else sees the game's local time with its place ("09:00, Sydney time"); everyone else sees the plain time. It is optional, and a game without it, from before it was kept, is shown in the reader's own time.
- **Rebuilding a game.** Before each event the clock is brought up to the event's `atMs`, which replays the seconds in between, and then the action is applied. The device that scores does the same before each action, so every device gets an identical game, down to the second.
- **Undoing a goal.** The rebuild keeps, in memory, the game each goal was scored in, and an undo goes back to it for what the goal changed. It is worked out from the events, never stored.
- **What stops a rebuild.** A gap in the order, or an event written by a newer version of the app. Both are errors, never a guess.

**Checking an event that arrives.** Phones have no account, so the server cannot trust what they send. `parseGameEvent` in [`packages/contracts`](../packages/contracts/src/gameEvent.ts) checks the shape of an event and the size of everything in it, and drops what it does not know. It tells an event from a newer version of the app, which is not an error of the sender, from a malformed one. It does not check whether the action is legal in its game: that is for the rebuild. Nor does it limit how much arrives in one request: `eventBatchRequestSchema` limits the events, and the bytes are for the endpoint.

**Storing them.** [`apps/server/src/gameEvents.ts`](../apps/server/src/gameEvents.ts) adds the events of a batch that the game does not have yet, all of them or none: each needs the game's control number and the next order. Appends to one game take turns, on whichever instance they run, and the database's keys allow one event per order and per id. A scorekeeper link is what lets a phone call it (see [Scorekeeper links](#scorekeeper-links)).

`gameEvent.test.ts` holds this in place: 60 random games with every kind of action are scored straight on the reducer, and rebuilt from their events on a "device" with another clock and other ids.

`realGames.test.ts` does the same with five tournament games that were shared from the app. A shared game carries its state but not the taps, so the taps are recovered from the log, mis-taps undone during the game included. Each game is rebuilt identical to what was shared: score, clocks, caps, possession times and log. Those games also show why the clock is brought up to date before each action: in the version that scored them, about three in ten rows had been logged one second behind the device's clock. Roster changes and log corrections made during a game do not appear in them, so only the simulated games cover those.

Two limits come from trusting the device's clock. If it is changed in the middle of a game, the time between the last event and the change can be lost in the rebuild. And a rebuild counts at most six hours between two events, the limit the app already has for a wrong clock.

### Following a game

Anyone following a game keeps two copies of it, because an event always arrives after the moment it happened, while the clock on their screen keeps running:

- **The confirmed game** changes only when an event arrives.
- **The game on screen** is a copy of it with the clock advanced to now. It is thrown away when the next event arrives, so whatever it had got ahead of, such as a cap that a late goal came before, is corrected.

Repeated and out-of-order events are harmless. When one is missing, the follower is told from which order to ask again, and when a newer version of the app wrote one, that it has to update. In both cases the game confirmed so far stays on screen. Event times are on the scorekeeper's clock, so whoever receives the events also has to supply the difference with the follower's clock.

The code is [`packages/core/src/followGame.ts`](../packages/core/src/followGame.ts) and, in the app, the `useFollowedGame` hook, fed from the server by `useLiveGame` (see [Live updates](#live-updates)). An organizer or the public opens a tournament's game with it: live while it goes on, with the latest point on top, and then as the report the scorekeeper's phone would show. `followGame.test.ts` follows 40 random games with delays, repeats and disorder, and `realGames.test.ts` the five real ones; all end up identical to the scorekeeper's.

## Live updates

`GET /api/tournaments/:tournamentId/games/:gameId/events` is a game's events as Server-Sent Events: the stored ones, then each new one. Only the tournament's organizers can open it. The [public page](#the-public-page) has a route of its own, which answers with the same function (`streamGame`, in [`apps/server/src/gameStream.ts`](../apps/server/src/gameStream.ts)).

```
retry: 2000
event: clock
data: 1798279200000

id: 1
data: {"v":1,"id":"…","order":1,…}
```

- **The game's streaming link** comes in a `stream` message, the address or `null`, first to every viewer and again when it changes. It has no id, so it does not count as an event.
- **What the game's teams are called now** comes in a `names` message, `{"A": …, "B": …}`, again when one is renamed. See "Team names are the tournament's" below.
- **A deleted game** ends its streams with a `gone` message, so its followers say so instead of connecting again.
- **A deleted tournament** just ends the streams of its list of games, and whoever connects again gets a 404.
- **Each message's id is the event's order.** A browser that connects again sends the last one as `Last-Event-ID` and gets what follows. `?from=<order>` asks the same for a new connection.
- **Between instances**, whatever adds, changes or removes a game or its events notifies a Postgres channel with the tournament's id and the game's (`announce`), in the same transaction. Every instance with viewers listens on a connection of its own and reads the new events from the table. The notification carries no events, and a viewer is always sent them in order, so a late or lost notification delays them and never skips one.
- **A listener that is lost is opened again**, and every game watched is read again. One that dies in silence, or hears nothing because the address goes through a pooler in transaction mode, is found by a check every 30 seconds: the database is asked to notify it.
- **An idle server does not listen.** The connection is open only while somebody is watching, so a database that sleeps when unused can.
- **An instance turns each event into text once**, however many are watching, and keeps it only while they are.
- **Nothing on the way may hold it back.** The response says `Cache-Control: no-cache, no-transform`, so that neither Caddy (`encode`) nor Cloudflare compresses it, and a heartbeat every 15 seconds keeps a quiet game's connection open. Previews go through the same code and Caddy.
- **A deploy** ends the streams, and viewers connect again. The app's hook also does so when the browser gives up, which it does on an error answer such as the one while the server restarts, and when the connection goes silent.
- **The viewer's clock** is corrected with the server's time, sent first and as the heartbeat. This assumes that the scorekeeper's phone is on time: if it is ahead, the newest events give it away, but one that is behind makes the running clocks of its followers read ahead by as much until the next event. The score and the report are never affected.

### The list of a tournament's games

`GET /api/tournaments/:tournamentId/games/live` keeps the organizers' panel up to date over a single connection, however many games it shows. It sends the whole list first (`games`), then each game that is new or has changed (`game`) and the id of each one deleted (`gone`). `GET …/games` answers with the list once.

- **A game's line is worked out from its events** (`gameSummary` in core), never stored: the teams and their colours, the score, and whether it is in progress, was left or has finished. While somebody watches, only the new events are read.
- **The clock is sent as the instant it was at zero**, or as its seconds if it is stopped, so a game sends nothing just because time passes.
- **One game cannot break the list.** Without events it is listed as not started. With an event that cannot be read, from a newer version for instance, it is listed as it was up to there, and says so.
- **Team names are the tournament's, not the game's.** A game's events keep the names it started with, and never change. So a game points to its two teams (`games.team_a_id`, `team_b_id`), and whatever shows it puts their current names over the ones in the events (`src/teamNames.ts`, core's `withTeamNames`), finished games included. Only the names: a team's colour is a default, and each game keeps its own. Renaming or removing a team calls `announce` for its games. A removed one leaves null, and the game goes back to the name in its events. The cached answer of a finished game's events is not touched: its names come from the list.
- **The streaming link is a column of the game too**, for anyone to see. An organizer sets it with `PUT …/games/:gameId` (`gameDetailsSchema`, http and https only), which calls `announce`, so the lists and whoever has the game open get it at once.
- **The scorekeeper's name is for organizers only.** It is a column of the game, not an event, and is added to the list only by the organizers' routes. What the public page gets (`GameListing` in contracts) does not have it.

### The public page

`/t/<slug>` shows a tournament to anyone with the link, and `/t/<slug>/games/<gameId>` one of its games, live or as a report. Its routes only read, never ask who is reading, and find the tournament by its slug ([`apps/server/src/publicPage.ts`](../apps/server/src/publicPage.ts)). An unknown slug and a game of another tournament are a 404.

| Under `/api/public/tournaments/:slug` | What it answers                                                                  |
| ------------------------------------- | -------------------------------------------------------------------------------- |
| `/`                                   | Name, days and venue                                                             |
| `/games/live`                         | The list of games, as the organizers' stream but without the scorekeepers' names |
| `/games/:gameId/events`               | A game's events, live                                                            |
| `/games/:gameId/events/:last`         | Its events up to the order `last`, all at once, in an answer that can be cached  |

- **An instance works the public list out once** and sends the same text to everyone, however many are watching. It is kept apart from the organizers' list, so that neither can be sent to the wrong reader.
- **A finished game is read from a cache.** The list says the order of its last event (`lastEvent`), and the page asks for the events at the address that includes it. Stored events never change, so that answer never goes stale: a correction is one more event, and so another address. Nothing has to be purged, and the code does not know which cache there is, if any: Cloudflare in production, the browser's own everywhere.
- **The cache has a limit of one hour**, only because of deleted games. The page itself drops a deleted game at once, since it is no longer in the list.
- **There is one connection per viewer.** While a finished game is open, the list's goes on, and says when the game is corrected, deleted or resumed. A game in progress has its own, and the list waits.

### In the app today

The game in progress is stored on the phone as its events only, and a reload rebuilds it from them. Those of a local game stay on the phone when the app is closed, and for a day the setup screen offers to go on with it. The control number is always 1, since nothing else can score a local game yet. A game that was under way when the app was updated has a state and no events, so its list starts from that state.

Match history and `/s/<id>` links keep the full state of a game instead, because they are only read, never played. Games saved before events existed open with the same report: `gamesBeforeEvents.test.tsx` opens seven of them from both places and compares each report with the one the older version showed.

## Game control

Only one device scores a game at a time. For each game, the server stores a **control number** (`games.control`) that goes up at every handover, and when the device holding it was last heard from (`games.seen_at`). The number is all that tells devices apart: each one is given a number nobody else has.

1. Every event carries the control number its device had when the event was created.
2. The server rejects events carrying an old number.
3. The previous device learns about the handover through the same live stream the game is followed by, which says the number once it has changed (`control` message).

A device that loses its connection keeps scoring and queues its events:

- **It still has control when it reconnects:** the queue is sent in order and the live view catches up.
- **Someone else took control meanwhile:** the queue is not uploaded. The phone lists what was not sent, so it can be passed on to whoever has control.

### Taking control

It needs a scorekeeper link that reaches the game: the division's, or the game's own. Any started game can have one of its own, made the first time it is shared, from the scorekeeper's menu or from the organizers' live panel, where it is also replaced and revoked.

| Under `/api/public/links/:token/games/:gameId` | What it does                                                                                              |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `POST /link`                                   | The game's own link, made if it has none                                                                  |
| `GET /events`                                  | The game's events, live, as the other streams, with who has control                                       |
| `GET /control`                                 | Whether the phone with control is online                                                                  |
| `POST /control`                                | Takes control: raises the number, and answers with it and all the events. Not for a finished game         |
| `POST /alive`                                  | With the number held, says that the phone is there. From a phone that has lost control it changes nothing |

- **A handover takes its turn with the appends**, on the same lock of the game's row, so the events it answers with are all the previous phone will ever have stored.
- **Offline is worked out, since servers keep nothing.** The phone with control says it is there every 10 seconds, and it is offline after 30 without it, on the database's clock. A phone with its screen off can count as offline: the warning only says that it may have unsent actions.
- **The previous phone** asks the outbox first, if it has events pending, what the server has of them, so that only what it lacks is listed. Then it lets go of the game and shows it live, with the way to take it back. Taking it back replaces its stored game with the server's, and keeps the unsent list.
- **One tab of a phone scores a game.** Tabs share the link and the stored game, and would share the control number too, so the one with the game in hand holds a Web Lock named after it. Going on with the game in another tab takes the lock, and the first one lets go. A tab that only finds the game, after a reload or as a duplicate, does not take it from another.
- **A finished game stays with whoever had it.** Its phone keeps control, and the server takes its events with no time limit, so it can still correct the result. Nobody else can: taking control is refused, and there is no route for organizers to add events. Undoing the final goal makes it a game in progress again, which can be taken over.

### Sending them from the phone

The outbox ([`eventOutbox.ts`](../apps/web/src/state/eventOutbox.ts), and the `useEventOutbox` hook) takes a game's list of events to the server. It is given the function that delivers a batch, so it knows nothing about addresses or who may send.

- **The queue is the game's own list.** The phone keeps all the events and how many the server has confirmed; what is after that is pending. Both are stored in `localStorage`, one key per game, before anything is sent, so closing the browser loses nothing. If the phone cannot store them, the game goes on in memory and the outbox says so.
- **One request at a time, in order**, with up to 200 events. No answer in 20 seconds, a 5xx or a 429 are temporary: it tries again after 2 seconds, then 4, up to 30, and at once when the connection returns or the page is visible again.
- **When in doubt, it sends again.** The server ignores what it already has, so a lost answer needs nothing special. On a gap it goes back to where the server says.
- **A refusal stops it, with its reason and the unsent events.** The server refuses a batch whole, even when an answer was lost and it already has the first events. So the outbox tries smaller batches until the refused event is alone, and the list of unsent events is exact. The reason is stored with the game until some events get through, so it is still said after a reload. Which reasons are final is in one place ([`outboxStop.ts`](../apps/web/src/state/outboxStop.ts)):

  | Reason                                | Final | What can still happen                                                                                             |
  | ------------------------------------- | ----- | ----------------------------------------------------------------------------------------------------------------- |
  | Another phone has control             | Yes   | Taking control back lets this phone score again, from the server's events. What was not sent stays listed, unsent |
  | The game has been removed             | Yes   | Nothing                                                                                                           |
  | The link is revoked (410)             | No    | Opening the new link on this phone sends them                                                                     |
  | The link does not exist (404)         | No    | Asked about again when the app is opened                                                                          |
  | The server does not accept the events | No    | Asked about again when the app is opened, since a new version of the app or of the server may solve it            |

- **A game's own link goes with the game.** It is removed with it, so the server can only answer that there is no such link. A revoked link is kept, so for a game's own link the phone reads that 404 as the game having been removed ([`TournamentSender.tsx`](../apps/web/src/state/TournamentSender.tsx)).
- **Cleaning up.** A game sent whole is removed a day after its last change, or before if the storage is full. One with unsent events stays until it is discarded.

The request and its answer are in [`gameEventBatch.ts`](../packages/contracts/src/gameEventBatch.ts). An answer about the events, a refusal included, is a 200; any other status is about the request.

**What the scorekeeper sees.** Under the game screen's header, a tournament game has one line of a fixed height ([`TournamentBar.tsx`](../apps/web/src/components/TournamentBar.tsx)): "Live · tournament · division", "Offline · N pending", or "N not sent · reason" once the outbox has stopped, which opens the list of them with why and what to do ([`UnsentDialog.tsx`](../apps/web/src/components/UnsentDialog.tsx)). Match history says the same of a game, in the same words, and opens the same list: it is "Shared", "Waiting to be sent" or "Not sent · reason". The list is worded from the events themselves ([`unsentActions.ts`](../apps/web/src/state/unsentActions.ts)) and can be copied. What the app records by itself is neither counted nor listed. A game that lost control keeps its list on its link's page too, which is where starting a new game leads.

**On the phone**, a game is a tournament's when `tournamentEntries.ts` has an entry for it, with the link it is sent with; any other game is local and never reaches the server. Every game with an entry has an outbox for as long as the app is open, so what a game left behind is still sent. The entry is also what lets the link's page offer to go on with a game after the tab is closed, without a connection too, and a link that replaced another takes over the games of its division.

[tournament-mode.md](tournament-mode.md#connection-and-game-control) describes the same rules as the user sees them.

## Web app addresses

The server delivers the app at the same address as the API: its files, and `index.html` for every page. Offline, or while the server is down, the service worker answers instead.

- **Routes are real paths** (`/history`, `/s/<id>`), not hashes (`/#/history`).
- **Links already shared keep opening.** The app moves an old hash address to its path when it opens. The GitHub Pages address redirects to the new domain, and has to for at least two years, which is how long a shared report lives after its last update. Pages cannot redirect from the server, so a small page does it (`deploy/pages/index.html`), keeping the path and the hash: an old link arrives as `/#/s/<id>` and opens the same report.
- **Today's share server stays as it is.** Moving it into our server is a separate, later step.
- **Match history and saved teams do not move to the new domain.** Browsers store them per address, and we accept losing them: there is no export tool.

## Sign-in codes

Organizers without Google type a six-digit code. The email has a button, which opens a page of the app with the code (`/sign-in#<token>`), to copy and enter where they asked to sign in, or to sign in right there. So the code can be read on the phone and typed on the computer, or in the installed app, which on an iPhone does not share its session with the browser that opens links.

**Opening the link uses nothing up**, however many times it is done. A link that signs in by being opened is spent by whatever opens it first: a mail scanner, the preview of a chat app or a browser loading pages ahead.

Better Auth makes and checks the codes ([`signIn.ts`](../apps/server/src/signIn.ts)). One works once, for 15 minutes and only for the address it was sent to, and asking for another replaces it. The link's token is the address and the code, encrypted with `AUTH_SECRET`, and it goes after the `#`, which browsers do not send. The page sends it to `POST /api/sign-in-code`, which answers with the code only while it works. The email never says the code itself, which would show in a phone's notifications. Whoever has the link has the code all the same.

There are only a million codes, so guessing is what has to be prevented:

- **A code lasts three mistakes.** The next try is refused even with the right one.
- **An address is sent ten codes an hour at most**, whoever asks and from wherever, counted in `request_counts` under the address's hash. So nobody gets more than 30 guesses an hour at an account. Someone who uses up the count of an address keeps its owner from asking for another code meanwhile, but not from using the last one sent, nor Google.
- **Each visitor can ask for five codes a minute and try five**, by Better Auth's own limits.
- **The database keeps the code encrypted with `AUTH_SECRET`**, not hashed: with so few codes, trying them all undoes a hash.

## Scorekeeper links

Each division has at most one link that works, `/join/<token>`, and so does each game that has been given one (see [Taking control](#taking-control)). Its organizers make, replace and revoke them ([`scorekeeperLinks.ts`](../apps/server/src/scorekeeperLinks.ts)). The token is the HMAC of a random seed with the server's `AUTH_SECRET`; the database keeps the seed and the token's hash, never the token. So a copy of the database opens nothing, and an organizer can still copy a link again. After a change of secret the links already given out go on working, but cannot be shown again. A revoked link is kept, so that whoever opens it is told. Requests with a link are limited by address, counted in `request_counts`: reading it, starting a game and sending events each on a count of its own. An address is deleted from there once its count has ended, when the next one starts ([`rateLimit.ts`](../apps/server/src/rateLimit.ts)). Better Auth's counts for signing in are apart, in `rate_limits`, because it deletes whatever looks old to it there.

Two requests do something with a link ([`linkGames.ts`](../apps/server/src/linkGames.ts)), and a revoked one is answered 410:

| Under `/api/public/links/:token` | What it does                                                                                                                                                                                                                                                                                                                                                                         |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `PUT /games/:gameId`             | With a division's link, registers a game of the division, with its two teams, the scorekeeper's name and its first event, or nothing. The id is the phone's, so it can be asked again. A game that does not follow the division's rules (only the water break can be dropped), statistics or team names is answered `changed`. With a prepared game's link, starts that game (below) |
| `POST /games/:gameId/events`     | Adds events to a game the link reaches, once registered, through `appendEvents`                                                                                                                                                                                                                                                                                                      |

Any holder of a division's link can send events to any of its games: what tells one phone from another is the control number, which only [taking control](#taking-control) moves. A prepared game's link reaches that game alone.

### Prepared games

An organizer can create a game before it is played (`POST /api/tournaments/:tournamentId/games`): a division, two of its teams, a field, and rules and statistics that start as the division's. It is a row of `games` with what was chosen in `games.prepared` and no events, created together with its link, which is at `…/games/:gameId/link`. The settings are copied, so a later change to the division does not reach it. Team names are read when they are needed, like any game's.

- **Its link says which game it is** (`game` in the answer, with the field and whether it has started), and its setup has the prepared rules and statistics and only its two teams. The phone takes the game's id, so there is nothing to create: registering it stores its first event.
- **The server refuses a game that is not as prepared** (`changed`): the teams and their sides, their names, the field, the rules (the water break included) and the statistics. The start time, the coin toss and the colors are free.
- **It starts once.** Registration locks the game's row, and a second phone is answered `started`. No link can store a game's first event any other way: events are only added to a game that has one.
- **It is not public until it starts.** The public list leaves it out and its events are a 404. The organizers' list has it, with `prepared` (the field and the teams' names), as not started.
- **The phone marks its entry as the game's own link** (`ownLink`), so that a division's link and a game's never send each other's games.

## Data model

| Entity               | Main fields                                                                                                         | Notes                                                                                              |
| -------------------- | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Organizer (`users`)  | id, email, name                                                                                                     | Better Auth account                                                                                |
| Tournament           | id, name, dates, venue, public slug                                                                                 | Can have several organizers                                                                        |
| Tournament organizer | tournament, organizer                                                                                               | Many to many; invitations by email                                                                 |
| Division             | id, tournament, name, rules, statistics                                                                             | The rules of today's game setup, water break included. A change only affects new games             |
| Team                 | id, division, name, color                                                                                           | Belongs to a single division, and no other team of it has its name                                 |
| Player               | id, team, name, number, gender                                                                                      | The roster is optional, and kept in the order it was written                                       |
| Scorekeeper link     | token (stored as a hash), division, game if it is one's, revoked                                                    | One per division and one per prepared game; one per game, made when it is prepared or first shared |
| Game                 | id, tournament, division, teams, game colors, field, start time, type, streaming link, status, starting scorekeeper | Preconfigured by an organizer or created by a scorekeeper                                          |
| Control              | game, control number, last heard                                                                                    | Columns of the game. Who is scoring now                                                            |
| Event                | id, game, order, timestamp, control number, format and rules versions, action                                       | Append-only, organizer corrections included                                                        |

One server hosts many tournaments at once, so every table with tournament data carries `tournamentId`, and queries and permissions filter by it. The server checks both the session and that the organizer belongs to the tournament in one place (`apps/server/src/access.ts`), and a tournament of someone else answers like one that does not exist.

**Deleting an account** (`DELETE /api/account`, [`account.ts`](../apps/server/src/account.ts)) is one transaction, and only ever about whoever is signed in. Better Auth's own deletion is not used: it checks before its transaction starts, and it asks for a session opened that same day.

- **It never leaves a tournament without organizers.** If there is one that nobody else organizes, nothing is deleted and the answer names them all.
- **It takes turns through locks, always in this order:** the account, then its tournaments by id. The account's lock holds back whatever would give it another tournament (creating one, accepting an invitation), and accepting takes it before the invitation too. The tournaments' is the one removing an organizer takes, so two organizers who leave at once cannot both go. Whoever was creating a tournament with a deleted account gets a 401.
- **What has the address and not the account goes too:** the invitations to it, and a code to sign in that nobody used, which would create the account again. The count of invitations it has sent is left to expire: its key is an id that no longer belongs to anyone.

The slug is made from the name when the tournament is created, and renaming it does not change it: the public link is permanent. A tournament's status (in preparation, in progress, finished) is not stored: it follows from its dates.

### Games without a tournament

Later on, a game that belongs to no tournament will be storable on the server too. It is not being built yet, and until then a local game stays on its phone. Whatever is added to store tournament games has to leave room for it:

- **A game and its events stand on their own.** A game is identified by its id and its events mean the same with or without a tournament. Nothing about one goes into the event format, or into the phone's outbox.
- **The tournament is around the storage, not inside it.** It decides who may write, who may read and which lists show the game. Adding, numbering and reading events must not come to depend on more of it than they do today.
- **Today the schema requires one**: `games` requires a tournament and a division, and `game_events` a tournament. Making them optional is a migration for that later step, which also has to say who owns such a game and how long it is kept.

Moving the share server into ours is a separate step too (see [Web app addresses](#web-app-addresses)).

## Scaling

- One deployment hosts many tournaments. There is no server per tournament.
- To grow: first a larger Hetzner plan (CX33), then more instances behind a load balancer.
- A finished game rarely changes, and a correction has another address, so the public page reads them from Cloudflare's cache (see [The public page](#the-public-page)).
- When an event arrives, the server serializes it once and sends that same text to every viewer.
- The server is one Node process, which uses one processor. A plan with more of them relieves what else runs on the machine, not that process.
- A [load test](load-test.md) before the first large tournament decides the server size.

## Local development

- `pnpm dev` at the root starts web and server together. Vite proxies `/api` to the local server, so local works like production: same origin, same cookies.
- Postgres runs locally with `docker compose up postgres`, or point `DATABASE_URL` at another one. Never develop against production data.
- Unfinished tournament screens stay behind the `VITE_TOURNAMENTS` flag, so `main` can always be deployed.

## CI/CD

GitHub Actions does everything; nothing is deployed by hand.

**On every merge to `main`:**

1. Lint and test every package.
2. Build one Docker image with the PWA and the server.
3. Push it to GitHub Container Registry.
4. Run the database migrations.
5. Deploy to Hetzner over SSH and restart the container.

**On every pull request:** a preview at `pr-<n>-preview.<domain>` with its own database, a branch of a Neon project that has no production data. It is updated on every push and deleted when the PR closes. Previews run on the production server, at most three at once, with limits on what they use; a PR that finds no place gets a comment instead, and its checks are not affected. [hosting.md](hosting.md#previews) explains the setup.

Secrets (database URL, OAuth, SMTP, SSH key) live in GitHub environment secrets and in the server's `.env`, never in the repository.

## Self-hosting

Anyone can run their own instance on any machine. [self-hosting.md](self-hosting.md) explains how:

- `docker compose up` starts the server and Postgres, with an optional container for nightly backups (`pg_dump`) to object storage.
- All configuration is in `.env`, documented in `.env.example`: database URL, public URL, SMTP and, optionally, Google keys. Without Google keys, organizers sign in by email only.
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
| A second server for the previews                        | Another machine to pay for and maintain. Three small containers fit next to production, and can be turned off at any time                         |
| `pr-<n>.preview.<domain>` for the previews              | Cloudflare's free certificate only covers one level of subdomains                                                                                 |
| Keeping the MIT license                                 | Would let someone offer a modified server as a closed service                                                                                     |

## Open questions

- **Transactional email provider:** Brevo or Scaleway.
