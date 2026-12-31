# Load test

What tournament mode holds: scorekeepers sending their games and viewers following them live, at the same time. It decides the size of the server ([hosting.md](hosting.md)) with figures. By default it is an hour with 40 scorekeepers and 1,000 viewers.

It is a [k6](https://grafana.com/docs/k6/latest/) script, [`apps/server/src/loadTest`](../apps/server/src/loadTest), run by hand. It only uses the addresses the app uses, so it needs nothing from the server but an organizer's session.

## What it does

1. **Prepares.** It creates a tournament called "Load test" with its divisions, teams and scorekeeper links, and stores 12 games already over.
2. **Scorekeepers.** Each opens a division's link, registers a game and sends each tap in a request of its own when it happens, about seven a minute with goals, turnovers and passes. Every 10 seconds the phone says it is there, and it keeps open the stream that tells of a change of control. The first games all start within two minutes, as a round does. When one ends, the next starts five minutes later.
3. **Viewers.** They arrive over the first five minutes. Each follows the list of games for up to 10 minutes, and then opens a game: three out of four times one being played, whose stream it follows for 1 to 15 minutes, and otherwise one that is over, which it reads whole. Then it starts again.
4. **Cleans up.** It deletes the games and the tournament.

The games are played through the app's own rules, and `loadTest.test.ts` checks on every pull request that the server still takes them.

**The streams are real ones**, held open with [xk6-sse](https://github.com/phymbert/xk6-sse), since k6 alone waits for a response to end. It is on k6's list of extensions, so k6 downloads it by itself. The script asks for k6 2.3.0 with xk6-sse 0.2.0, whichever k6 is installed: with k6 2.4 that version does not work, and the one that does cannot be downloaded this way yet.

**The limits per address stay as they are.** All the scorekeepers come from one address, like those of a venue's wifi, which is what the limits of the scorekeeper links are made for. 40 scorekeepers make about 300 requests of events a minute, and 1,200 are allowed. The script takes no more than 80 scorekeepers for that reason, and fails if a single request is turned away (`rate_limited`). The public page has no such limit.

## Run it

[Install k6](https://grafana.com/docs/k6/latest/set-up/install-k6/), 1.2 or later, and build the script after every change:

```bash
pnpm install
pnpm --filter server load-test:build
```

Ask for a sign-in code, as the app does. `SITE` is the server to test, as in its `PUBLIC_URL`:

```bash
SITE=http://localhost:3000
EMAIL=you@example.com
curl -X POST "$SITE/api/auth/email-otp/send-verification-otp" \
  -H 'Content-Type: application/json' -H "Origin: $SITE" \
  -d "{\"email\":\"$EMAIL\",\"type\":\"sign-in\"}"
```

The email's button opens a page with the code, which works once, for 15 minutes. Sign in with it. The session goes to `COOKIE`, and is good for as many runs as you like:

```bash
CODE=123456
export COOKIE=$(curl -si "$SITE/api/auth/sign-in/email-otp" \
  -H 'Content-Type: application/json' -H "Origin: $SITE" \
  -d "{\"email\":\"$EMAIL\",\"otp\":\"$CODE\"}" |
  sed -n 's/^set-cookie: \([^;]*\).*/\1/Ip' | paste -sd ';')
```

k6 reads `COOKIE` from there, so it is not in the command:

```bash
k6 run -e SITE="$SITE" -e MINUTES=5 -e SCOREKEEPERS=10 -e VIEWERS=100 \
  apps/server/dist/load-test.js
```

When you have finished, sign out:

```bash
curl -X POST "$SITE/api/auth/sign-out" -H "Cookie: $COOKIE" \
  -H 'Content-Type: application/json' -H "Origin: $SITE" -d '{}'
```

| Setting        | Default | What it is                                                  |
| -------------- | ------- | ----------------------------------------------------------- |
| `SITE`         |         | The address of the server to test                           |
| `COOKIE`       |         | The organizer's session                                     |
| `MINUTES`      | 60      | How long. Under five, few viewers get to open a game        |
| `SCOREKEEPERS` | 40      | Games at the same time, up to 80                            |
| `VIEWERS`      | 1000    | Viewers at the same time. Each takes up to 1.6 MB of memory |

To keep what it prints, add `2>&1 | tee -i load-test.txt` at the end. The `-i` matters: without it, Ctrl+C stops `tee` too, before the cleaning up is written.

**To stop it, press Ctrl+C once** and wait for it to say what it has deleted. A second Ctrl+C leaves at once, without deleting anything.

To try it on your own machine the server needs `PUBLIC_URL`, `AUTH_SECRET` and somewhere to send email. [Mailpit](https://mailpit.axllent.org) catches it: `docker run -d -p 1025:1025 -p 8025:8025 axllent/mailpit`, with `SMTP_HOST=localhost`, `SMTP_PORT=1025` and `SMTP_FROM=test@example.com`, shows it on <http://localhost:8025>.

### Against production

It loads the real server and writes in the real database, so do it when nobody is using the app, and not on a day with a tournament.

1. Take a copy of the database, or check that the provider keeps one.
2. Close the previews: [Turn them off](hosting.md#turn-them-off). They share the server, and are not what is being measured. Do not merge to `main` until the test ends: a deploy restarts the server and cuts every stream.
3. Run it from a computer with a cable, 2 GB of memory free and nothing else to do: if it runs out, the system kills k6. Do not run it on the server.
4. On the server, write down once a minute what the machine and each container use:

   ```bash
   nohup sh -c 'for i in $(seq 75); do date; free -m; vmstat 1 2 | tail -1; docker stats --no-stream; sleep 57; done' > /root/load-test.txt &
   ```

5. Start with `MINUTES=5`. It says whether Cloudflare lets a thousand connections from one address through: if it does not, `streams_refused` and `streams_cut` go up, and what is being measured is Cloudflare, not the server.
6. Run the whole hour, with only `SITE`.
7. Check that it ends with "Deleted the tournament". If it could not, or k6 was killed and cleaned nothing, delete it in the database, and its games and events go with it:

   ```sql
   select id, slug, starts_on from tournaments where name = 'Load test';
   delete from tournaments where id = '<its id>';
   ```

8. Sign out, and turn the previews on again.

## Read the results

k6 ends with an error if one of these is not met:

| Figure                           | What it is                                                     | Limit                    |
| -------------------------------- | -------------------------------------------------------------- | ------------------------ |
| `event_delivery`                 | From a scorekeeper's tap to a viewer's phone                   | 95% in 1 s, 99% in 3 s   |
| `list_opening`                   | From opening the public page to seeing the games               | 95% in 2 s               |
| `http_req_duration{name:events}` | Storing a tap                                                  | 95% in 0.5 s, 99% in 2 s |
| `http_req_failed{name:events}`   | Taps that had to be sent again                                 | Under 0.1%               |
| `events_refused`, `rate_limited` | Events the server did not take, and requests over a limit      | None                     |
| `streams_refused`, `streams_cut` | Streams that did not open, or ended without the viewer leaving | None                     |

The general `http_req_duration` says nothing: it counts how long the streams were open.

Then the server's own figures decide. The server is one Node process, so **it can use one processor and no more**: `docker stats` shows that as 100%, whatever the machine has.

| In the hour, after everyone has arrived                                | Decision                                                                                           |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| All the limits met, the server under 60% and memory to spare           | Stay on CX23                                                                                       |
| The server's process close to 100%                                     | A second instance. A CX33 alone does not help, since one process does not use its other processors |
| The machine short of processor or memory, but not the server's process | CX33                                                                                               |
| Limits not met with the machine idle                                   | Look at the database and at Cloudflare first. A larger server changes nothing                      |

## Results

### Production, one hour (31 December 2026)

Against the CX23 with Caddy, Cloudflare and the managed database in between, and with the previews open. 40 scorekeepers and 1,000 viewers, all from one address, from 12:04 to 13:05 UTC:

| Figure                                             | Result                       |
| -------------------------------------------------- | ---------------------------- |
| `event_delivery`                                   | 95% in 271 ms, 99% in 366 ms |
| `list_opening`                                     | 95% in 159 ms                |
| `http_req_duration{name:events}`                   | 95% in 193 ms, 99% in 244 ms |
| Events stored                                      | 14,121                       |
| Taps failed, events refused, requests over a limit | 0                            |
| Streams refused                                    | 0                            |
| Streams cut                                        | **1** of 8,661               |
| Messages received by the viewers                   | 1,381,912 (732 MB)           |
| k6's memory                                        | 1.6 GB                       |
| The machine's two processors                       | 32% on average, 49% at most  |
| The machine's memory                               | Not measured                 |

It ended with an error for the stream that was cut, the only limit not met. What cut it is not known. It was not a restart of the server, which would have cut them all, and the app opens a stream again two seconds after it is cut.

The processor is Hetzner's own figure, a reading about every 30 seconds, and it counts everything on the machine: the server, Caddy, the previews and the system. In the 45 minutes before the test it was 17% on average, so the load added about 15 points, a third of one processor. How much of that was the server's process was not measured apart. Even in the highest reading, everything together used what one processor gives.

### Production, five minutes (31 December 2026)

The rehearsal for the hour, against the CX23 with Caddy, Cloudflare and the managed database in between, and with the previews open. 40 scorekeepers and 1,000 viewers, with everyone connected for the last four minutes, all from one address:

| Figure                                             | Result                       |
| -------------------------------------------------- | ---------------------------- |
| `event_delivery`                                   | 95% in 292 ms, 99% in 359 ms |
| `list_opening`                                     | 95% in 155 ms                |
| `http_req_duration{name:events}`                   | 95% in 218 ms, 99% in 291 ms |
| Taps failed, events refused, requests over a limit | 0                            |
| Streams refused or cut                             | 0                            |
| Messages received by the viewers                   | 129,601 (96 MB)              |
| k6's memory                                        | 1.2 GB                       |

So Cloudflare lets the thousand connections through. The server's processor and memory were not measured.

### A developer's machine, five minutes (30 December 2026)

This checks the test, **not the size of the server**. The server ran without Caddy or Cloudflare on two processors of a desktop AMD Ryzen 7 7800X3D, far faster than a CX23's, with Postgres and k6 on the same machine and so no network.

40 scorekeepers and 1,000 viewers, with everyone connected for the last four minutes:

| Figure                                             | Result                     |
| -------------------------------------------------- | -------------------------- |
| `event_delivery`                                   | 95% in 27 ms, 99% in 33 ms |
| `list_opening`                                     | 95% in 5 ms                |
| `http_req_duration{name:events}`                   | 95% in 22 ms, 99% in 28 ms |
| Taps failed, events refused, requests over a limit | 0                          |
| Streams refused or cut                             | 0                          |
| Messages received by the viewers                   | 130,017 (78 MB)            |
| The server's process, with everyone connected      | About 3% of a processor    |
| Its memory, at most                                | 181 MB                     |
| k6's memory                                        | 1.1 GB                     |

In another run the server was killed halfway and started again. The test failed, as it should, for the 68 streams cut, and every event was stored all the same.

### Decision

**Stay on CX23.** At first 10 to 20 people are expected at once. With fifty times as many, for an hour, it answered as fast as in the five minutes and lost no tap. The machine kept half of its processor free even at the highest reading. Before a tournament with several thousand viewers, repeat the test with that many and measure the server's process apart, since it cannot use more than one processor: [Read the results](#read-the-results) says what to do then.
