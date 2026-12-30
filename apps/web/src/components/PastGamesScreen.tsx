import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { back, navigate } from '../hooks/useRoute';
import { useCopy } from '../hooks/useCopy';
import { usePreservedScroll } from '../hooks/usePreservedScroll';
import { UnsentDialog, UnsentLists } from './UnsentDialog';
import { PageHeader } from './PageHeader';
import { useT } from '../i18n/useT';
import { DispatchCtx, StateCtx, useTournament } from '../state/gameHooks';
import { gameHasEnded } from '@scorekeeper/core';
import type { GameState } from '@scorekeeper/core';
import {
  deleteGameFromHistory,
  gameStartedAtMs,
  groupGamesByDate,
  loadGameHistory,
} from '../state/gameHistory';
import { addressOf } from '../state/route';
import type { TournamentEntry } from '../state/tournamentEntries';
import { isFinal, stopWords } from '../state/outboxStop';
import {
  hasUnsent,
  isSentWhole,
  loadTournamentGame,
  subscribeTournamentGames,
} from '../state/tournamentGameStorage';
import { isTapped } from '../state/unsentActions';
import { ConfirmDeleteGameDialog } from './ConfirmDeleteGameDialog';
import { GameScoreline } from './GameScoreline';
import { CrossIcon, HistoryIcon, LinkIcon } from './icons';
import { SectionCard } from './SectionCard';
import { cardAction, secondaryButton, pageBody, pageClass } from './ui';
import ReportScreen from './ReportScreen';
import { formatDayHeading, formatInGameZone, formatTime } from '../state/dateFormat';

/**
 * The archive of finished games, reached from the setup screen's menu.
 *
 * A page of its own (/history, and /history/<id> for one game's report), opened
 * over the setup screen, which App keeps mounted underneath so the form survives
 * the round trip. The games themselves come from localStorage rather than from the
 * reducer — they are other games, and the one in the reducer is the one being set up.
 *
 * The list stays mounted under an open game too, so backing out of a report comes
 * back to the list where it was scrolled to.
 *
 * The list is read once, on mount, into local state: nothing else on the device
 * writes to the archive while this screen is open (the only writer is the game in
 * progress, and there isn't one), so re-reading storage on every render would be
 * work with no answer to give. Deleting updates both at once.
 *
 * A tournament's game says so, and whether the server has all of it. Deleting it takes
 * it off this list alone: what is stored to be sent is not the archive's.
 */
export default function PastGamesScreen({ openId }: { openId: string | null }) {
  const { t, lang } = useT();
  const [games, setGames] = useState<GameState[]>(() => loadGameHistory());
  const [pendingDelete, setPendingDelete] = useState<GameState | null>(null);

  const { entries } = useTournament();
  const entryOf = (game: GameState) => entries.find((e) => e.gameId === game.id);

  const groups = useMemo(() => groupGamesByDate(games), [games]);
  const open = games.find((g) => g.id === openId) ?? null;

  // An address naming a game that is not here (deleted, or from another device)
  // falls back to the list rather than showing nothing.
  useEffect(() => {
    if (openId !== null && !open) navigate({ name: 'history' }, { replace: true });
  }, [openId, open]);
  usePreservedScroll(open !== null);

  const matchLabel = (g: GameState) =>
    `${g.config.teams.A.name} ${g.scores.A} — ${g.scores.B} ${g.config.teams.B.name}`;

  const remove = (g: GameState) => {
    deleteGameFromHistory(g.id);
    setGames((all) => all.filter((x) => x.id !== g.id));
    setPendingDelete(null);
  };

  const deleteNote = (game: GameState) => {
    if (!entryOf(game)) return undefined;
    const note = t('confirmDeleteGameTournament');
    if (isSentWhole(game.id)) return note;
    const stop = loadTournamentGame(game.id)?.stop;
    const left = stop && isFinal(stop) ? 'confirmDeleteGameNotSent' : 'confirmDeleteGameWaiting';
    return `${note} ${t(left)}`;
  };

  // A game from the archive is read, never played: the report is handed the stored
  // state through the same context the live one reads, with a dispatch that does
  // nothing. That is the whole of "read-only" — every control that could change a
  // game (the log editor, "back to the game", "new game") is either absent in this
  // mode or dispatches into a void, and the game currently set up underneath is
  // untouched whatever happens here.
  return (
    <>
      {open && (
        <StateCtx.Provider value={open}>
          <DispatchCtx.Provider value={noopDispatch}>
            <ReportScreen mode="archived" onBack={() => back({ name: 'history' })} />
          </DispatchCtx.Provider>
        </StateCtx.Provider>
      )}
      <div hidden={open !== null} className={`${pageClass} pb-10`}>
        <PageHeader
          title={t('pastGamesTitle')}
          backLabel={t('btnBack')}
          onBack={() => back({ name: 'setup' })}
        />

        <div className={pageBody}>
          {games.length === 0 && (
            <SectionCard>
              <p className="text-sm text-chalk/60">{t('pastGamesEmpty')}</p>
            </SectionCard>
          )}

          {/* One card per day, the date as its heading and the games split by
            hairlines inside it — the report's and the setup screen's card, rather
            than loose rows under a bare title. */}
          <div className="space-y-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4 lg:space-y-0">
            {groups.map((group) => (
              <SectionCard
                key={group.key}
                title={formatDayHeading(group.atMs, lang, group.timeZone)}
                icon={<HistoryIcon size="w-4 h-4" />}
                className="!space-y-0"
              >
                <ul className="mt-1">
                  {group.games.map((game) => {
                    // A game the volunteer left from the menu rather than one the
                    // scoreline (or a cap) ended: said with a small tag beside the time,
                    // in grey rather than amber, since an archived game has nothing left
                    // for anyone to act on. A game with no win conditions only ever ends
                    // from the menu, so it is never tagged (gameHasEnded).
                    const unfinished = !gameHasEnded(game);
                    const entry = entryOf(game);
                    return (
                      <li key={game.id} className="border-t border-line first:border-t-0">
                        <div className="flex items-stretch gap-2">
                          {/* The row and its cross are siblings rather than nested buttons:
                        a button inside a button is invalid, and the cross must not be
                        a way of opening the game it deletes. */}
                          <button
                            type="button"
                            data-past-game={game.id}
                            className="flex-1 min-w-0 text-left py-3 active:scale-[0.99]"
                            onClick={() => navigate({ name: 'historyGame', id: game.id })}
                          >
                            <div className="flex items-center gap-2 text-xs text-chalk/50">
                              <span className="font-clock text-sm">
                                {/* The day is the card's heading, so a row only needs the time it started. */}
                                {formatInGameZone(
                                  formatTime,
                                  gameStartedAtMs(game),
                                  game.timeZone,
                                  t,
                                )}
                              </span>
                              {entry && (
                                <span className="font-board uppercase tracking-wide text-[10px] text-chalk/60 border border-chalk/40 rounded-sm px-1.5 py-px">
                                  {t('pastGameTournament')}
                                </span>
                              )}
                              {unfinished && (
                                <span
                                  data-unfinished
                                  className="font-board uppercase tracking-wide text-[10px] text-chalk/60 border border-dashed border-chalk/40 rounded-sm px-1.5 py-px"
                                >
                                  {t('pastGameUnfinished')}
                                </span>
                              )}
                            </div>
                            <GameScoreline teams={game.config.teams} scores={game.scores} />
                          </button>
                          <button
                            type="button"
                            className="-mr-3.5 flex w-11 shrink-0 items-center justify-center text-chalk/40 active:scale-95"
                            aria-label={t('deleteGameAria', { match: matchLabel(game) })}
                            onClick={() => setPendingDelete(game)}
                          >
                            <CrossIcon size="w-4 h-4" />
                          </button>
                        </div>
                        {entry && <TournamentStatusRow entry={entry} />}
                      </li>
                    );
                  })}
                </ul>
              </SectionCard>
            ))}
          </div>
        </div>

        {pendingDelete && (
          <ConfirmDeleteGameDialog
            match={matchLabel(pendingDelete)}
            note={deleteNote(pendingDelete)}
            onConfirm={() => remove(pendingDelete)}
            onCancel={() => setPendingDelete(null)}
          />
        )}
      </div>
    </>
  );
}

/** What this phone has stored of a tournament game, as it changes. */
function useStoredGame(gameId: string) {
  const [game, setGame] = useState(() => loadTournamentGame(gameId));
  useEffect(() => {
    const read = () => setGame(loadTournamentGame(gameId));
    read();
    return subscribeTournamentGames(read);
  }, [gameId]);
  return game;
}

/**
 * How much of a tournament game the server has, why it has stopped getting the rest if it
 * has, and its public address to pass on.
 */
function TournamentStatusRow({ entry: { gameId, slug } }: { entry: TournamentEntry }) {
  const { t } = useT();
  const game = useStoredGame(gameId);
  const [showUnsent, setShowUnsent] = useState(false);
  const sent = useSyncExternalStore(subscribeTournamentGames, () => isSentWhole(gameId));
  const stop = game && hasUnsent(game) ? game.stop : null;
  // What was left behind when another phone took over, before this one took it back.
  const before = game?.unsent?.filter(hasUnsent) ?? [];
  const words = stop && stopWords(stop);
  const state = words
    ? `${t('pastGameNotSent')} · ${t(words.title)}`
    : t(sent || game?.stop ? 'pastGameShared' : 'pastGameWaiting');
  return (
    <div data-tournament-game className="space-y-2 pb-3">
      <div className="flex min-h-8 items-center justify-between gap-3">
        <p className={`text-xs ${words ? 'font-semibold text-signal' : 'text-chalk/60'}`}>
          {state}
        </p>
        {/* A removed game has no public page left. */}
        {slug && stop?.reason !== 'noSuchGame' && (
          <CopyGameLink url={addressOf({ name: 'publicGame', slug, gameId })} />
        )}
      </div>
      {words && <p className="text-xs text-chalk/60">{t(words.text)}</p>}
      {game && stop && (
        <button
          type="button"
          className={`${secondaryButton} w-full`}
          onClick={() => setShowUnsent(true)}
        >
          {t('unsentShow', { n: game.events.slice(game.confirmed).filter(isTapped).length })}
        </button>
      )}
      <UnsentLists gameId={gameId} lists={before} />
      {showUnsent && game && stop && (
        <UnsentDialog
          gameId={gameId}
          events={game.events}
          confirmed={game.confirmed}
          stop={stop}
          onClose={() => setShowUnsent(false)}
        />
      )}
    </div>
  );
}

function CopyGameLink({ url }: { url: string }) {
  const { t } = useT();
  const { copied, copy } = useCopy(url);
  return (
    <button
      type="button"
      className={`${cardAction} shrink-0 whitespace-nowrap`}
      onClick={() => void copy()}
    >
      <LinkIcon size="w-4 h-4" />
      <span aria-live="polite">
        {t(copied === null ? 'shareCopyLink' : copied ? 'copied' : 'copyFailed')}
      </span>
    </button>
  );
}

/** See the archived report above: nothing here may change a game that is over. */
const noopDispatch = () => {};
