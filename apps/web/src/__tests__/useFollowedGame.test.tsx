import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  defaultConfig,
  emptyReplay,
  recordAction,
  type GameEvent,
  type GameReplay,
  type RecordableAction,
} from '@scorekeeper/core';
import ReportScreen from '../components/ReportScreen';
import { useFollowedGame, type FollowedGame } from '../hooks/useFollowedGame';
import { I18nProvider } from '../i18n';
import { GameProvider } from '../state/GameContext';
import { DispatchCtx, StateCtx } from '../state/gameHooks';

const T = new Date('2026-06-01T10:00:00').getTime();

const config = {
  ...defaultConfig,
  teams: { A: { name: 'RAVENS', color: '#112233' }, B: { name: 'FOXES', color: '#cc2200' } },
};

/** The scorekeeper's phone: a game whose taps come at these seconds. */
function score(...taps: [seconds: number, action: RecordableAction][]): readonly GameEvent[] {
  return taps.reduce(
    (game: GameReplay, [seconds, action], i) =>
      recordAction(game, action, { atMs: T + seconds * 1000, control: 1, id: `e${i + 1}` }),
    emptyReplay('g'),
  ).events;
}
const events = score(
  [0, { type: 'START_GAME', config }],
  [0, { type: 'BEGIN_PLAY' }],
  [10, { type: 'PULL_THROWN' }],
  [40, { type: 'GOAL', team: 'A' }],
  [60, { type: 'PULL_THROWN' }],
);

let followed: FollowedGame;
interface Props {
  gameId?: string;
  events: readonly GameEvent[];
  offset?: number;
  report?: boolean;
}
function Follower({ gameId = 'g', events, offset = 0, report = false }: Props) {
  // A new array on every render, as a caller might well pass.
  followed = useFollowedGame(gameId, [...events], offset);
  if (!report) return null;
  return (
    <StateCtx.Provider value={followed.state}>
      <DispatchCtx.Provider value={() => {}}>
        <ReportScreen mode="shared" />
      </DispatchCtx.Provider>
    </StateCtx.Provider>
  );
}

const wait = (seconds: number) => act(() => vi.advanceTimersByTime(seconds * 1000));

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(T);
});
afterEach(() => vi.useRealTimers());

describe('useFollowedGame', () => {
  it('runs the clock between events, and a late one corrects it', () => {
    const { rerender } = render(<Follower events={events.slice(0, 3)} />);
    wait(45);
    expect(followed.state.gameSeconds).toBe(45);
    expect(followed.state.status).toBe('live');

    // The goal of second 40 arrives at 45: five seconds of the pull clock have gone by.
    rerender(<Follower events={events.slice(0, 4)} />);
    expect(followed.state.scores.A).toBe(1);
    expect(followed.state.points[0].durationSeconds).toBe(30);
    expect(followed.state.gameSeconds).toBe(45);
    expect(followed.state.secondary).toMatchObject({ kind: 'pull', seconds: 5 });
    wait(3);
    expect(followed.state.gameSeconds).toBe(48);
  });

  it('starts at the right second when opened in the middle of a game', () => {
    vi.setSystemTime(T + 75_000);
    render(<Follower events={events} />);
    expect(followed.state.gameSeconds).toBe(75);
  });

  it.each([
    ['visibilitychange', () => document.dispatchEvent(new Event('visibilitychange'))],
    ['pageshow', () => window.dispatchEvent(new Event('pageshow'))],
  ])('catches up at once on %s', (_name, comeBack) => {
    render(<Follower events={events.slice(0, 3)} />);
    vi.setSystemTime(T + 30_000);
    act(() => void comeBack());
    expect(followed.state.gameSeconds).toBe(30);
  });

  it('reads the clock of the phone that scores', () => {
    // This device is two minutes ahead of it.
    vi.setSystemTime(T + 120_000);
    const { rerender } = render(<Follower events={events.slice(0, 3)} offset={-120_000} />);
    wait(20);
    expect(followed.state.gameSeconds).toBe(20);
    rerender(<Follower events={events.slice(0, 3)} offset={-115_000} />);
    expect(followed.state.gameSeconds).toBe(25);
  });

  it('never shows the game earlier than its last event', () => {
    render(<Follower events={events} offset={-3_600_000} />);
    wait(5);
    expect(followed.state.gameSeconds).toBe(60);
    expect(followed.state.status).toBe('live');
  });

  it('says what is missing and keeps the game running meanwhile', () => {
    const { rerender } = render(<Follower events={[events[4], ...events.slice(0, 3)]} />);
    wait(20);
    expect(followed).toMatchObject({ missingFrom: 4, newerVersion: false });
    expect(followed.state.gameSeconds).toBe(20);
    wait(45);
    rerender(<Follower events={[events[4], ...events.slice(0, 3), events[3]]} />);
    expect(followed.missingFrom).toBeNull();
    expect(followed.state.points).toHaveLength(1);
    expect(followed.state.status).toBe('live');
  });

  it('says when the game needs a newer version of the app', () => {
    render(<Follower events={[...events.slice(0, 3), { ...events[3], v: 99 }]} />);
    expect(followed).toMatchObject({ missingFrom: null, newerVersion: true });
    expect(followed.state.status).toBe('live');
  });

  it('starts over when it is given another game', () => {
    const { rerender } = render(<Follower events={events} />);
    rerender(<Follower gameId="other" events={[]} />);
    expect(followed.state).toMatchObject({ id: 'other', phase: 'config', points: [] });
  });

  it('stops ticking when the game has been left', () => {
    const left = score(
      [0, { type: 'START_GAME', config }],
      [0, { type: 'BEGIN_PLAY' }],
      [30, { type: 'END_GAME' }],
    );
    const { rerender } = render(<Follower events={left.slice(0, 2)} />);
    expect(vi.getTimerCount()).toBe(1);
    rerender(<Follower events={left} />);
    expect(vi.getTimerCount()).toBe(0);
    expect(followed.state.phase).toBe('report');
  });

  it('leaves nothing on the device', () => {
    const finished = score(
      [0, { type: 'START_GAME', config: { ...config, targetScore: 1, halfTimeEnabled: false } }],
      [0, { type: 'BEGIN_PLAY' }],
      [10, { type: 'PULL_THROWN' }],
      [40, { type: 'GOAL', team: 'A' }],
    );
    const { rerender } = render(<Follower events={finished.slice(0, 3)} />);
    wait(45);
    rerender(<Follower events={finished} />);
    expect(followed.state.status).toBe('finished');
    expect(sessionStorage).toHaveLength(0);
    expect(localStorage).toHaveLength(0);
  });

  it('feeds the report, which follows the game', () => {
    // Under the app's own provider, as every page is: it holds this device's game.
    const page = (received: readonly GameEvent[]) => (
      <I18nProvider>
        <GameProvider>
          <Follower report events={received} />
        </GameProvider>
      </I18nProvider>
    );
    const { container, rerender } = render(page(events.slice(0, 3)));
    const outcomes = () =>
      [...container.querySelectorAll('[data-outcome]')].map((e) => e.getAttribute('data-outcome'));
    wait(45);
    expect(screen.getAllByText('RAVENS').length).toBeGreaterThan(0);
    expect(outcomes()).toEqual(['open']);
    rerender(page(events.slice(0, 4)));
    expect(outcomes()).toEqual(['hold']);
  });
});
