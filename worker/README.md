# Share server

A Cloudflare Worker that stores shared reports in Workers KV. When a scorekeeper
taps **Share** on a finished game, the app uploads the game here and sends a short
link to the app itself — `https://xaviml.github.io/ultimate-scorekeeper/#/s/k3J9xQ2aBc`
— which fetches the game back from this server and shows the report.

It runs on Cloudflare's free plan. The app works without it; sharing is simply not
offered until the app is built with the server's address.

## What it does

| Request             | Body / header             | Answer                                 |
| ------------------- | ------------------------- | -------------------------------------- |
| `POST /games`       | the game                  | `201 { id, token }`                    |
| `PUT /games/:id`    | the game + `Bearer token` | `204` (only the phone that created it) |
| `GET /games/:id`    | —                         | `200 { payload, updatedAt }` or `404`  |
| `DELETE /games/:id` | `Bearer token`            | `204` (only the phone that created it) |

- **No API key.** Anything in a web app is public, so the app holds none. Each game
  gets an **edit token** when it is created; only the sharing phone keeps it, and
  the store keeps only its SHA-256.
- **Limits:** a game is at most 64 KB (a real one is under 6 KB), and each IP
  address may write 20 times a minute.
- **Expiry:** a game is deleted two years after its last update. Deleting a game
  from match history in the app does not delete its link.

## Setting it up (once)

You need a free [Cloudflare account](https://dash.cloudflare.com/sign-up). Then, from
this folder:

```bash
cd worker

# 1. Sign this computer in to your Cloudflare account (opens the browser).
npx wrangler@4 login

# 2. Create the store, and put the id it prints in wrangler.toml, as the `id` of
#    the GAMES namespace. (Done for this repository; a fork needs its own.)
npx wrangler@4 kv namespace create GAMES

# 3. Deploy. It prints the address, e.g.
#    https://ultimate-scorekeeper-share.<your-subdomain>.workers.dev
npx wrangler@4 deploy
```

4. Tell the app where the server is: create `.env.production` in the **repository
   root** (it is committed — the address is public anyway):

   ```
   VITE_SHARE_API_URL=https://ultimate-scorekeeper-share.<your-subdomain>.workers.dev
   ```

   The next deploy of the app offers sharing.

Redeploy the Worker (`npx wrangler@4 deploy`) whenever anything in `src/` or
`../src/state/sharePayload.ts` changes — the payload format is shared with the app.

## Running it locally

```bash
cd worker && npx wrangler@4 dev          # serves on http://localhost:8787, with a local store
```

and in the repository root, `.env.development.local` (ignored by git):

```
VITE_SHARE_API_URL=http://localhost:8787
```

then `yarn dev`. The share sheet itself needs HTTPS, so on `yarn dev` over the LAN
only **Copy link** is offered; the deployed site shares.

## Looking after it

```bash
npx wrangler@4 kv key list --binding GAMES --remote             # every shared game
npx wrangler@4 kv key delete "game:<id>" --binding GAMES --remote  # take one down by hand
```

The tests live with the app's (`src/__tests__/shareWorker.test.ts`, and
`shareGame.test.tsx`, which runs the app against this handler) and run with `yarn test`.
