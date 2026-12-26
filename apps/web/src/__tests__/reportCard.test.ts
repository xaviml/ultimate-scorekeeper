import { beforeEach, describe, expect, it } from 'vitest';
import { en } from '../i18n/en';
import type { TFunc } from '../i18n/useT';
import { createInitialState, defaultConfig } from '../state/gameReducer';
import {
  gameLoser,
  reportMeta,
  shareMessage,
  teamStatRows,
  type StatRow,
} from '../state/reportCard';
import type { GameState, LogEntry, PointRecord } from '../state/types';

/** Same shape as the real translator, without standing up the provider. */
const t: TFunc = (key, vars) => {
  const raw = en[key] as string;
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vars[name] ?? ''));
};

function point(patch: Partial<PointRecord> = {}): PointRecord {
  return {
    scoredBy: 'A',
    offense: 'A',
    isBreak: false,
    durationSeconds: 10,
    half: 1,
    turnovers: 0,
    ...patch,
  };
}

let nextLogId = 1;
function entry(patch: Partial<LogEntry> = {}): LogEntry {
  return {
    id: nextLogId++,
    wallClock: '10:00:00',
    atMs: 0,
    gameSeconds: 0,
    type: 'goal',
    ...patch,
  };
}

/** See reportScreenStats.test.tsx — defaultConfig is a shared singleton, so it has to be cloned. */
function baseState(): GameState {
  const state = createInitialState(structuredClone(defaultConfig));
  state.phase = 'report';
  state.status = 'finished';
  return state;
}

beforeEach(() => {
  nextLogId = 1;
});

describe('teamStatRows', () => {
  const layout = (rows: { label: string; sub?: boolean }[]) =>
    rows.map((r) => (r.sub ? `  ${r.label}` : r.label));
  const find = (label: string) => (rows: StatRow[]) => rows.find((r) => r.label === label)!;

  it('puts each qualifying row under the figure it qualifies', () => {
    const state = baseState();
    state.config.statsMode = 'teams';
    state.config.trackTurnovers = true;
    state.config.trackPasses = true;

    expect(layout(teamStatRows(state, t))).toEqual([
      'Holds',
      '  Clean',
      'Breaks',
      '  Clean',
      'Turnovers',
      'Possessions scored',
      'Passes',
      '  Per possession',
      'Timeouts',
    ]);
  });

  // Every possession a team had, over every point the game recorded turnovers for: a
  // clean hold is one possession and one goal, and a point turned over twice gives
  // the receiving team two possessions and the other team one.
  it('counts possessions scored out of every possession the team had', () => {
    const state = baseState();
    state.config.statsMode = 'teams';
    state.config.trackTurnovers = true;
    state.points = [
      point({ scoredBy: 'A', offense: 'A', turnovers: 0 }),
      point({ scoredBy: 'A', offense: 'B', isBreak: true, turnovers: 1 }),
      point({ scoredBy: 'B', offense: 'B', turnovers: 2 }),
    ];
    const row = find('Possessions scored')(teamStatRows(state, t));
    // A: 1 (point 1) + 1 (point 2, after B lost it) + 1 (point 3, between B's two) = 3, scored 2.
    // B: 0 + 1 + 2 = 3, scored 1.
    expect([row.a, row.aPct, row.b, row.bPct]).toEqual(['2/3', '67%', '1/3', '33%']);
  });

  it('drops the turnover-derived rows when turnovers are not recorded', () => {
    const state = baseState();
    state.config.statsMode = 'none';

    expect(layout(teamStatRows(state, t))).toEqual(['Holds', 'Breaks', 'Timeouts']);
  });

  it('counts holds out of the points received, with the percentage', () => {
    const state = baseState();
    state.points = [
      point({ scoredBy: 'A', offense: 'A' }),
      point({ scoredBy: 'B', offense: 'A', isBreak: true, turnovers: 1 }),
      point({ scoredBy: 'B', offense: 'B' }),
      point({ scoredBy: 'A', offense: 'A' }),
    ];

    expect(find('Holds')(teamStatRows(state, t))).toEqual({
      label: 'Holds',
      a: '2/3',
      b: '1/1',
      aPct: '67%',
      bPct: '100%',
    });
  });

  it('dashes the percentage of a team that has received no point yet', () => {
    const state = baseState();
    state.points = [point({ scoredBy: 'A', offense: 'A' })];
    const holds = find('Holds')(teamStatRows(state, t));

    expect(holds.b).toBe('0/0');
    expect(holds.bPct).toBe('—');
  });

  it('counts breaks out of break chances, with the clean ones under them', () => {
    const state = baseState();
    state.config.statsMode = 'teams';
    state.config.trackTurnovers = true;
    state.points = [
      // B pulls; A turns it over, B scores at once: one chance, converted cleanly.
      point({ scoredBy: 'B', offense: 'A', isBreak: true, turnovers: 1 }),
      // B pulls; A turns it over, B turns it back, A turns it over again, B scores:
      // two chances, one converted, not clean.
      point({ scoredBy: 'B', offense: 'A', isBreak: true, turnovers: 3 }),
      // B pulls; A turns it over once, B gives it back, A scores: one chance missed.
      point({ scoredBy: 'A', offense: 'A', turnovers: 2 }),
    ];
    const rows = teamStatRows(state, t);
    const at = rows.findIndex((r) => r.label === 'Breaks');

    expect(rows[at]).toEqual({ label: 'Breaks', a: '0/0', b: '2/4', aPct: '—', bPct: '50%' });
    expect(rows[at + 1]).toEqual({ label: 'Clean', a: '0', b: '1', sub: true });
  });

  it('counts a break with no turnover recorded as a chance taken', () => {
    // A Callahan, or a Turn tap that never happened: the break is real, so the
    // row must not read more breaks than chances.
    const state = baseState();
    state.config.statsMode = 'teams';
    state.config.trackTurnovers = true;
    state.points = [point({ scoredBy: 'B', offense: 'A', isBreak: true, turnovers: 0 })];
    const breaks = find('Breaks')(teamStatRows(state, t));

    expect(breaks.b).toBe('1/1');
    expect(breaks.bPct).toBe('100%');
  });

  it('shows breaks as a plain count, with no percentage, when turnovers are not recorded', () => {
    const state = baseState();
    state.config.statsMode = 'none';
    state.points = [point({ scoredBy: 'B', offense: 'A', isBreak: true })];

    expect(find('Breaks')(teamStatRows(state, t))).toEqual({ label: 'Breaks', a: '0', b: '1' });
  });
});

describe('the report text', () => {
  it('names the loser only once the scoreline finished the game', () => {
    const state = baseState();
    state.scores = { A: 15, B: 12 };
    state.status = 'finished';
    expect(gameLoser(state)).toBe('B');
    state.status = 'paused';
    expect(gameLoser(state)).toBeNull();
    // With no win conditions, ending it from the menu is how such a game ends.
    state.config.winConditionsEnabled = false;
    expect(gameLoser(state)).toBe('B');
  });

  it('puts the field, the date and start time, and the duration in the meta line', () => {
    const state = baseState();
    state.config.fieldNumber = '3';
    const start = new Date(2026, 6, 30, 9, 0).getTime();
    state.log = [
      entry({ type: 'gameStart', wallClock: '11:00:00', atMs: start }),
      entry({ type: 'gameEnd', wallClock: '12:07:30', atMs: start + 4050_000 }),
    ];

    const meta = reportMeta(state, t);
    expect(meta).toHaveLength(3);
    expect(meta[0]).toBe('Field 3');
    // The year stays: a report opened weeks later still says when it was played.
    expect(meta[1]).toBe('30/07/2026 09:00');
    expect(meta[2]).toBe('68 min');
  });

  it('leaves the field out when none was entered, rather than printing an empty one', () => {
    const state = baseState();
    state.config.fieldNumber = '  ';
    expect(reportMeta(state, t).some((m) => m.startsWith('Field'))).toBe(false);
  });

  it('shares the result, then the field and when it started, then the link', () => {
    const state = baseState();
    state.config.teams = {
      A: { name: 'RAVENS', color: '#ff0000' },
      B: { name: 'FOXES', color: '#0000ff' },
    };
    state.scores = { A: 15, B: 12 };
    state.config.fieldNumber = '3';

    state.log = [entry({ type: 'gameStart', atMs: new Date(2026, 10, 22, 9, 5).getTime() })];

    const text = shareMessage(state, t, 'https://example.org/#/s/k3J9xQ2aBc');
    // Digits rather than a month name, whatever the app's language: the message
    // is forwarded to people reading in any language. And a blank line before
    // the link, so it stands apart.
    expect(text).toBe(
      'RAVENS 15 — 12 FOXES\nField 3 · 22/11/2026 09:05\n\nhttps://example.org/#/s/k3J9xQ2aBc',
    );
  });

  it('shares no empty details line for a game with no field and no start', () => {
    const state = baseState();
    state.config.fieldNumber = '';
    expect(shareMessage(state, t, 'https://x/#/s/1')).toBe(
      `${state.config.teams.A.name} 0 — 0 ${state.config.teams.B.name}\n\nhttps://x/#/s/1`,
    );
  });
});
