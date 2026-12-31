# Tournament mode

Tournament mode is **being built** and is hidden in the app until it is ready. So far organizers can sign in, delete their account, create and delete tournaments, edit their basic details, set up their divisions with their rules, add each division's teams, with an optional roster, and invite others to organize them. They also have the live panel, where they follow the games, open their reports, delete them and give each one a streaming link. The public page is ready too, at the tournament's permanent link (`/t/<slug>`). The Share screen gives that link and one scorekeeper link per division, to copy or show as a QR code; opening a scorekeeper link leads to the short setup and the game screen. Organizers can also prepare a game from the live panel, with its teams, field and settings, and share that game's own link; and what happens there reaches the panel and the public page live. A reload, or opening the link again on the same phone, goes on with the game. Without a connection the game screen says so and how much is pending, and a phone that has lost control lists what was not sent. Another phone can take a game over through the game's own link, shared from the game menu or the live panel. Match history labels tournament games, and says why one is not being sent. Organizer corrections are still to come. This document says what it does and for whom; [architecture.md](architecture.md) says how it is built.

## Vision

An organizer prepares the tournament, scorekeepers join with a link, and anyone can follow the games live.

- **It is an optional layer.** Using the app on its own stays exactly as it is: no account, no server, no connection needed.
- **Only organizers have an account.** Scorekeepers and the public use links, without logging in.
- **Everyone sees the same report.** The one behind a public link is identical to the one on the scorekeeper's phone.
- **It complements Ultimate Tournament (UT).** UT remains the tool for the official schedule and results. Tournament mode neither replaces it nor imports data from it.

## Roles

| Role        | How they get in                                                       | What they can do                                                                                                                                                                           |
| ----------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Organizer   | Login with Google or a code by email; screens designed for a computer | Create the tournament, its divisions, teams and rosters; invite other organizers; create preconfigured games; generate and revoke links; follow games live; edit and delete finished games |
| Scorekeeper | Link to their division or to one game, no login                       | Enter their name, choose the two teams and keep score; continue a game already started, using its link                                                                                     |
| Public      | Permanent public tournament link, no login                            | See live scores, results and reports. Nothing is editable                                                                                                                                  |
| Local use   | Open the app, as today                                                | Everything the app does today, with no tournament and no account                                                                                                                           |

## Main flow

1. The organizer signs in and creates the tournament: name, dates, venue, co-organizers, divisions with their rules, and the teams in each division.
2. They share one scorekeeper link per division (copied or as a QR code) and the public tournament link.
3. The scorekeeper opens the division link, enters their name, chooses the two teams and completes the short setup. The game starts on today's game screen.
4. Every action reaches the organizer's live panel and the public page as it happens.
5. When the game ends, its report stays published in the tournament. The phone that scored it can still correct it, and only an organizer can delete it.

### What the scorekeeper decides

Getting started must be as simple as possible: open the link, enter a name, make the on-field decisions and start. The setup follows today's order, without the steps that are not theirs.

| Situation            | The scorekeeper decides                                                                                                                                                                                        |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Game from a division | The two teams (existing ones only), each team's color for this game, the field, the start time, the coin toss (who pulls, gender ratio, side), and whether to drop the water break if the organizer enabled it |
| Preconfigured game   | Only the start time, the coin toss and the colors                                                                                                                                                              |

They never decide the division, the template, the rules or the statistics. If the organizer did not enable the water break, the option does not appear.

## Connection and game control

Only one device scores a game at a time. Losing the connection loses nothing as long as that device keeps control.

| Situation                               | What happens                                                                                                                                                                |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Starting a tournament game              | Needs a connection: the game is registered on the server. It gets a link of its own when prepared or first shared                                                           |
| Scoring with a connection               | Each action is sent at once; the organizer and the public see it live                                                                                                       |
| The connection drops                    | The scorekeeper keeps scoring as usual. Actions are kept on the phone and the indicator reads "Offline · N pending"                                                         |
| The connection returns, with control    | Pending actions are sent in order and the live view catches up                                                                                                              |
| Someone else opens the game link        | They see the game live and can tap "Take control". If the phone that was scoring is offline, they are warned that it may have unsent actions. They are not asked for a name |
| A phone loses control                   | It switches to watching the game live, without scoring. It can take control back the same way                                                                               |
| Two tabs of one phone                   | Only one scores. Going on with the game in another takes it from the first                                                                                                  |
| The connection returns, without control | Pending actions are not uploaded. The phone lists what was not sent, to pass on to whoever has control                                                                      |
| The game ends                           | Nobody can take control of it any more: its link only shows it. The phone that scored it can still correct it, with no time limit (see below)                               |
| An organizer corrects a finished game   | The correction is a new event. The phone receives it the next time it opens that game with a connection                                                                     |

### Correcting a finished game

The most likely mistake at the end of a game is the last goal, and the scorekeeper is the one who notices it.

- **The scorekeeper has no time limit.** While the phone still has the game open, they go back to it from the report and undo the goal as at any other moment. Without a connection, the correction is sent when it returns.
- **Undoing the final goal puts the game back in progress**, on the live panel and the public page too, and another phone can take it over again.
- **The way back is only that open game.** After starting another one, or closing the app's tab, the link does not offer the finished game again: it is not listed to go on with.
- **Organizers cannot correct a finished game yet.**

The mechanism behind these rules is in [architecture.md](architecture.md#game-control).

## Functional decisions

| Topic                           | Decision                                                                                                                  |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Creating games                  | By default a game is created when the scorekeeper chooses two teams; the organizer sets no matchups                       |
| Preconfigured games             | The organizer can create one with its own teams, field and settings, and share its link                                   |
| Optional game details           | Type (pool, bracket, quarter-final, final…), not built yet, and streaming link (http or https)                            |
| Divisions                       | Several per tournament, each with its own configuration                                                                   |
| Teams                           | Belong to a single division; created in the app, not imported from other tools                                            |
| Same teams in two games at once | Allowed without a warning; the organizer deletes the extra one                                                            |
| Statistics                      | The organizer's choice for each division: goals and assists, turnovers, who turned it over and passes. Not lines, for now |
| Changing a division's rules     | Only affects new games                                                                                                    |
| Scorekeeper's name              | Only that of whoever starts the game, shown as such, visible only to organizers                                           |
| Organizers                      | Several per tournament with the same permissions, invited by email                                                        |
| Deleting a tournament           | Any organizer can, while none of its games has started; see below                                                         |
| Deleting an account             | Each organizer can delete their own, unless a tournament would be left without organizers; see below                      |
| Public link                     | Always available, also after the tournament ends, unless the tournament is deleted                                        |

### Deleting a tournament

It is for one created by mistake or as a trial, so published results never disappear in one tap.

- **It is refused while any of its games has started**, finished ones included. Those have to be deleted first, one by one, from the live panel.
- **Everything else goes with it:** divisions, teams, links, invitations and prepared games that have not started. It cannot be undone.
- **Whoever has it open is told:** the live panel, the public page and the scorekeeper links say that there is no such tournament or that the link does not work.

### Deleting an account

Organizers delete their own account from the page with their tournaments, next to "Sign out". Nobody can delete someone else's.

- **It is refused while they are the only organizer of a tournament.** The app names those tournaments and leads to each one, to invite someone else, who has to accept, or to delete it.
- **What goes:** their name, email address and Google details, their sessions on every device, and the invitations sent to their address that they have not accepted. It cannot be undone. Signing in again with the same address starts an empty account.
- **What stays:** the tournaments they organized with others, with the invitations they sent, and everything on their phone. Local games, saved teams, match history and scorekeeper links have nothing to do with the account.

## Screens

### New

| Screen            | For         | Content                                                                                                                                                                                                             |
| ----------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| My tournaments    | Organizer   | List with status (in preparation, in progress, finished) and a create button; signing out and deleting the account                                                                                                  |
| Tournament editor | Organizer   | Details, organizers, divisions with their rules (water break included), and what its games record, and teams with an optional roster, reusing the roster importer                                                   |
| Share             | Organizer   | One scorekeeper link per division and the public link, with copy and QR. Scorekeeper links can be revoked and regenerated                                                                                           |
| Live panel        | Organizer   | Games by division, in progress and finished, with score, time and scorekeeper's name; open, edit or delete them; share the link of a game in progress; create preconfigured games; set game type and streaming link |
| Tournament entry  | Scorekeeper | Tournament and division, name, team picker and the short setup                                                                                                                                                      |
| Tournament page   | Public      | Games in progress on top, then all games by day, the latest first, with filters by day, division and team; game type and a camera that opens the stream                                                             |
| Game view         | Public      | While it is played, a live view: the score, what is going on and the latest point first. Once over, the scorekeeper's report, read-only. A camera leads to the stream if there is a link                            |

### Changes to existing screens

- **Game screen:** a "Live · tournament · division" header, the connection indicator, and "Share game link" in the menu.
- **Match history:** still one list. Tournament games carry a label, their status ("Shared", "Waiting to be sent" or, when the phone has stopped sending it, "Not sent" with why, what to do and the list of unsent actions) and "Copy link". The game screen gives the same reason. Deleting one only removes it from the phone.
- **Main menu:** a discreet "Organize a tournament" entry.

## Entities

- A **tournament** has one or more organizers and one or more **divisions**.
- A **division** has its own rules and its own **teams**. A team can have a roster of **players**.
- A **game** is played by two teams of a division. It is preconfigured by an organizer or created by a scorekeeper.
- A **scorekeeper link** opens a division or a single game.
- A game is made of **events**, and one device at a time has **control** of it.

The fields of each entity are in the [data model](architecture.md#data-model).

## Out of scope

- Full schedule.
- Standings and brackets.
- Collecting spirit scores (SOTG).
- Accounts for scorekeepers or the public. Syncing a user's own games to an account was considered and postponed.
- Push notifications.
- Two devices scoring the same game at once: points would be duplicated and undos would cross.
- Requiring a connection for the whole game: this was the first version of the rule, changed so that scoring can go on offline.

## Roadmap

Each phase is made of small pull requests that leave the app working. Phase 2 is the key one: it settles all the infrastructure before any tournament feature is written.

| Phase                   | Scope                                                                                                                                                                                                |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0. Prepare              | These two documents, the AGPL-3.0-or-later license, the move to pnpm                                                                                                                                 |
| 1. Monorepo             | Move the app to `apps/web`; extract `packages/core`; games as a list of events; VS Code setup                                                                                                        |
| 2. End-to-end skeleton  | `apps/server` with Hono and `/health`; Postgres and Drizzle with migrations; Dockerfile and `docker compose`; Hetzner, domain and Cloudflare; CI/CD and previews; the web app served from the server |
| 3. Organizer            | Login (Google and code by email), tournaments, divisions, teams and rosters, co-organizers                                                                                                           |
| 4. Scorekeeper and live | Division links, entry and short setup, events sent to the server, SSE, public page, live panel                                                                                                       |
| 5. Remaining features   | Taking control, offline queue, preconfigured games, game type and streaming, organizer corrections, tournament games in match history                                                                |
| 6. Real-world trial     | Load test (k6: dozens of scorekeepers and about a thousand viewers for an hour) and a pilot at a small tournament                                                                                    |
