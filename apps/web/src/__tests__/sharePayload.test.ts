import { describe, expect, it, vi } from 'vitest';
import { createInitialState, defaultConfig, gameReducer } from '@scorekeeper/core';
import type { ReducerAction, GameState } from '@scorekeeper/core';
import { parseOldHash, parseRoute, routePath } from '../state/route';
import { decodeGamePayload, encodeGamePayload, payloadFingerprint } from '../state/sharePayload';

/** A short game with a roster, turnovers and named scorers — enough for every part of the report. */
function playedGame(): GameState {
  const players = (p: string) =>
    ['Anna', 'Marc', 'Laia', 'Pau', 'Núria', 'Jordi', 'Clara'].map((name, i) => ({
      id: `${p}${i}`,
      number: String(i * 3 + 1),
      name,
    }));
  const config = {
    ...structuredClone(defaultConfig),
    statsMode: 'players' as const,
    trackedTeam: null,
    trackTurnovers: true,
    trackPasses: true,
    trackGoalPlayers: true,
    players: { A: players('a'), B: players('b') },
  };
  let s = gameReducer(createInitialState(config), { type: 'START_GAME', config });
  const d = (a: ReducerAction) => (s = gameReducer(s, a));
  d({ type: 'BEGIN_PLAY' });
  for (let k = 0; k < 5; k++) {
    for (let i = 0; i < 5; i++) d({ type: 'TICK' });
    d({ type: 'PULL_THROWN' });
    d({ type: 'PASS' });
    if (k % 2) d({ type: 'TURNOVER' });
    d({ type: 'PASS' });
    const team = s.possessionTeam!;
    d({ type: 'GOAL', team });
    d({ type: 'SET_GOAL_PLAYERS', team, scorerId: `${team.toLowerCase()}1`, assistId: null });
  }
  return s;
}

/** A payload for any text, written the way the app writes one. */
async function payloadFor(text: string): Promise<string> {
  const stream = new Response(text).body!.pipeThrough(new CompressionStream('deflate-raw'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return `1.${btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}

describe('the shared-game payload', () => {
  it('carries the same game', async () => {
    const game = playedGame();
    const result = await decodeGamePayload(await encodeGamePayload(game));

    if (!result.ok) throw new Error(result.reason);
    expect(result.game).toEqual(JSON.parse(JSON.stringify(game)));
  });

  it('is a format version and base64url', async () => {
    expect(await encodeGamePayload(playedGame())).toMatch(/^1\.[A-Za-z0-9_-]+$/);
  });

  it('fingerprints the same game the same, and a changed one differently', async () => {
    const game = playedGame();
    const once = payloadFingerprint(await encodeGamePayload(game));
    expect(payloadFingerprint(await encodeGamePayload(structuredClone(game)))).toBe(once);
    expect(
      payloadFingerprint(await encodeGamePayload({ ...game, scores: { A: 1, B: 0 } })),
    ).not.toBe(once);
  });

  it('refuses a payload cut short, rather than showing half a game', async () => {
    const payload = await encodeGamePayload(playedGame());
    const result = await decodeGamePayload(payload.slice(0, Math.floor(payload.length / 2)));
    expect(result).toEqual({ ok: false, reason: 'invalid' });
  });

  it('tells a payload from a newer build apart from a broken one', async () => {
    const payload = await encodeGamePayload(playedGame());
    expect(await decodeGamePayload(payload.replace(/^1\./, '2.'))).toEqual({
      ok: false,
      reason: 'newerVersion',
    });
    expect(await decodeGamePayload('garbage')).toEqual({ ok: false, reason: 'invalid' });
    expect(await decodeGamePayload('1.!!!')).toEqual({ ok: false, reason: 'invalid' });
  });

  it('refuses something that is not shaped like a game', async () => {
    expect(await decodeGamePayload(await payloadFor('{"hello":"world"}'))).toEqual({
      ok: false,
      reason: 'invalid',
    });
  });

  it('stops inflating a small payload that would expand into megabytes', async () => {
    const bomb = await payloadFor(JSON.stringify({ x: ' '.repeat(5_000_000) }));
    expect(bomb.length).toBeLessThan(15_000);
    expect(await decodeGamePayload(bomb)).toEqual({ ok: false, reason: 'invalid' });
  });
});

describe('the shared-game address', () => {
  it('is a page of the app of its own', () => {
    expect(parseRoute('/s/k3J9xQ2aBc')).toEqual({ name: 'shared', linkId: 'k3J9xQ2aBc' });
    expect(routePath({ name: 'shared', linkId: 'k3J9xQ2aBc' })).toBe('/s/k3J9xQ2aBc');
    expect(parseRoute('/s/')).toEqual({ name: 'setup' });
    // A malformed escape is a bad address, not a crash.
    expect(parseRoute('/s/%')).toEqual({ name: 'setup' });
    expect(parseRoute('/history/%')).toEqual({ name: 'setup' });
  });

  it('is under the path the app is served from', () => {
    vi.stubEnv('BASE_URL', '/ultimate-scorekeeper/');
    const shared = { name: 'shared', linkId: 'k3J9xQ2aBc' } as const;
    expect(routePath(shared)).toBe('/ultimate-scorekeeper/s/k3J9xQ2aBc');
    expect(parseRoute('/ultimate-scorekeeper/s/k3J9xQ2aBc')).toEqual(shared);
    expect(parseOldHash('#/s/k3J9xQ2aBc')).toEqual(shared);
    vi.unstubAllEnvs();
  });
});
