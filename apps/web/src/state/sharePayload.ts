/**
 * How a shared game travels between the phone and the share server — the one format
 * both ends read, which is why this file imports nothing but types: the Worker in
 * `worker/` bundles it too, so the server refuses exactly what the app would fail to
 * open.
 *
 * The report is a pure read of a `GameState` (see gameHistory.ts), so the game is
 * sent whole and opens on the recipient's phone exactly as it reads on the sender's.
 * It is the state as JSON, deflated (`CompressionStream`, built into browsers and
 * Workers, so no dependency) and written in base64url, prefixed by a format version
 * so a later format can be told apart and a payload from a newer build refused with
 * a message rather than misread. A heavily tracked game is ~20 KB of JSON and ~4 KB
 * here.
 *
 * Only what the report needs is sent: `history`, the undo stack, is dropped — it is a
 * third of a tracked game's JSON, and a shared game is read, never played. The
 * reader puts an empty one back (`reviveGameState`).
 */
import type { GameState } from '@scorekeeper/core';

export const SHARE_FORMAT_VERSION = 1;

/**
 * The largest payload the server accepts, in characters. The largest game measured
 * is ~5 KB, so this is more than ten times any real one while keeping what a single
 * upload can cost the store small.
 */
export const MAX_PAYLOAD_CHARS = 64 * 1024;

/**
 * The most a payload may inflate to. A real game is tens of KB; the cap is there so
 * a few KB of crafted payload cannot decompress into something that takes a phone
 * (or the Worker) down.
 */
const MAX_INFLATED_BYTES = 2 * 1024 * 1024;

export type DecodedPayload =
  { ok: true; game: GameState } | { ok: false; reason: 'invalid' | 'newerVersion' };

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  // In chunks: spreading a whole game's bytes into one call overflows the stack.
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function deflate(text: string): Promise<Uint8Array> {
  const stream = new Response(text).body!.pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Inflates, giving up past `MAX_INFLATED_BYTES` rather than reading on. */
async function inflate(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const reader = new Response(bytes)
    .body!.pipeThrough(new DecompressionStream('deflate-raw'))
    .getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MAX_INFLATED_BYTES) {
      void reader.cancel();
      throw new Error('payload too large');
    }
    chunks.push(value);
  }
  const all = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.length;
  }
  return new TextDecoder().decode(all);
}

export async function encodeGamePayload(state: GameState): Promise<string> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { history, ...rest } = state;
  return `${SHARE_FORMAT_VERSION}.${toBase64Url(await deflate(JSON.stringify(rest)))}`;
}

/**
 * The bare minimum a report reads straight through. A payload is input anyone could
 * have written, so anything not even shaped like a game is refused here rather than
 * left to crash the report halfway down.
 */
function looksLikeGame(value: unknown): value is GameState {
  if (!value || typeof value !== 'object') return false;
  const g = value as Partial<GameState>;
  return (
    typeof g.id === 'string' &&
    !!g.config &&
    typeof g.config === 'object' &&
    !!g.config.teams?.A &&
    !!g.config.teams?.B &&
    !!g.scores &&
    typeof g.scores.A === 'number' &&
    typeof g.scores.B === 'number' &&
    Array.isArray(g.log) &&
    Array.isArray(g.points)
  );
}

/**
 * The game a payload carries, as stored — not yet revived: the app layers it over a
 * fresh state (`reviveGameState`), the server only needs to know it is a game.
 */
export async function decodeGamePayload(payload: string): Promise<DecodedPayload> {
  if (payload.length > MAX_PAYLOAD_CHARS) return { ok: false, reason: 'invalid' };
  const dot = payload.indexOf('.');
  const version = Number(payload.slice(0, dot));
  if (dot < 1 || !Number.isInteger(version)) return { ok: false, reason: 'invalid' };
  // A newer build's payload: the app on this phone is out of date, not the game broken.
  if (version > SHARE_FORMAT_VERSION) return { ok: false, reason: 'newerVersion' };
  try {
    const parsed: unknown = JSON.parse(await inflate(fromBase64Url(payload.slice(dot + 1))));
    return looksLikeGame(parsed) ? { ok: true, game: parsed } : { ok: false, reason: 'invalid' };
  } catch {
    return { ok: false, reason: 'invalid' };
  }
}

/**
 * A cheap fingerprint of a payload, so the phone can tell whether the game changed
 * since it was last uploaded without keeping the whole payload around. Change
 * detection, not security (cyrb53).
 */
export function payloadFingerprint(payload: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
