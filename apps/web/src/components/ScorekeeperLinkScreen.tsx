import { useCallback, useEffect, useMemo, useState } from 'react';
import { replayGame, type GameReplay } from '@scorekeeper/core';
import { useAnswer } from '../hooks/useAnswer';
import { navigate } from '../hooks/useRoute';
import { useT } from '../i18n/useT';
import { useCurrentGame, useTournament } from '../state/gameHooks';
import { newGameAsksFirst } from '../state/newGame';
import type { TournamentEntry } from '../state/tournamentEntries';
import { loadTournamentGame, unsentLists } from '../state/tournamentGameStorage';
import { fetchScorekeeperEntry } from '../state/tournamentsApi';
import { ConfirmLeaveGameDialog } from './ConfirmLeaveGameDialog';
import { PageHeader } from './PageHeader';
import { SectionCard } from './SectionCard';
import { TournamentGameSetup } from './TournamentGameSetup';
import { UnsentLists } from './UnsentDialog';
import { WatchedGame } from './WatchedGame';
import {
  barPageClass,
  bodyText,
  narrowBody,
  pageBody,
  primaryButton,
  secondaryButton,
  secondaryButtonOnPitch,
} from './ui';

/** Nobody signs in here, so there is no session to run out. */
const noSession = () => {};

/** A stored game, or null for one this build cannot read. */
function storedReplay(gameId: string): GameReplay | null {
  try {
    const stored = loadTournamentGame(gameId);
    return stored ? replayGame(gameId, stored.events) : null;
  } catch {
    return null;
  }
}

/**
 * The latest game started here that has not finished, with what it takes to go on with it.
 * A prepared game's link (`gameId`) is about that game alone.
 */
function useUnfinishedGame(
  token: string,
  divisionId: string | undefined,
  gameId: string | undefined,
) {
  const { state } = useCurrentGame();
  const { entries } = useTournament();
  const entry = [...entries]
    .reverse()
    .find((e) =>
      gameId !== undefined
        ? e.gameId === gameId
        : e.token === token || (!e.ownLink && e.divisionId === divisionId),
    );
  const inHand = entry !== undefined && entry.gameId === state.id;
  // The one in hand is read from memory, which is never behind what is stored.
  const stored = useMemo(
    () => (entry && !inHand ? storedReplay(entry.gameId) : null),
    [entry, inHand],
  );
  // A prepared game's link is the only way back to it, even once another was started.
  if (!entry || entry.lost || (entry.left && !entry.ownLink && gameId === undefined)) return null;
  const game = inHand ? state : stored?.state;
  if (!game || game.status === 'finished') return null;
  return { entry, inHand, stored, game };
}

/**
 * The games of this link that another phone has taken over, and those with actions this one
 * could not send: they stay listed here, where a new game leads, so that they can still be
 * passed on, and the game watched or taken back.
 */
function useTakenGames(token: string, divisionId: string | undefined, gameId: string | undefined) {
  const { entries } = useTournament();
  return useMemo(
    () =>
      entries
        .filter((e) =>
          gameId !== undefined
            ? e.gameId === gameId
            : e.token === token || e.divisionId === divisionId,
        )
        .flatMap((e) => {
          const lists = unsentLists(loadTournamentGame(e.gameId));
          const replay = e.lost || lists.length > 0 ? storedReplay(e.gameId) : null;
          if (!replay) return [];
          const { teams } = replay.state.config;
          const { scores } = replay.state;
          return [
            {
              gameId: e.gameId,
              title: `${teams.A.name} ${scores.A} — ${scores.B} ${teams.B.name}`,
              lost: e.lost === true,
              lists,
            },
          ];
        }),
    [entries, token, divisionId, gameId],
  );
}

/**
 * What a scorekeeper link opens (/join/<token>): the short setup of a game of its division,
 * or of the one game prepared for it, and the way back into one already started here,
 * which needs no connection. A game that another phone is scoring is shown live, to be
 * taken over: that of a game's own link, or the one in the address (`watched`). Like the
 * public page it is not opened from anywhere in the app, so it has no way back, only the menu.
 */
export default function ScorekeeperLinkScreen({
  token,
  gameId: watched,
}: {
  token: string;
  gameId?: string;
}) {
  const { t } = useT();
  const load = useCallback(() => fetchScorekeeperEntry(token), [token]);
  const { answer, setAnswer, retry } = useAnswer(load, noSession);
  const tournament = useTournament();
  const [another, setAnother] = useState(false);
  const [confirmResume, setConfirmResume] = useState(false);
  const current = useCurrentGame();

  // A connection coming back is a retry nobody had to ask for.
  const unreachable = answer?.ok === false && (answer.status === 0 || answer.status >= 500);
  useEffect(() => {
    if (!unreachable) return;
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [unreachable, retry]);

  const entry = answer?.ok ? answer.data : null;
  const divisionId = entry?.setup?.divisionId;
  const prepared = entry?.game ?? null;
  const gameId = prepared?.id;
  /** The one game this page is about, if it is about one. */
  const only = watched ?? gameId;
  const tournamentName = entry?.tournament ?? '';
  const divisionName = entry?.division ?? '';
  const { adopt } = tournament;
  useEffect(() => {
    if (divisionId || gameId)
      adopt(
        divisionId ?? '',
        token,
        { tournament: tournamentName, division: divisionName },
        gameId,
      );
  }, [adopt, divisionId, token, tournamentName, divisionName, gameId]);

  const unfinished = useUnfinishedGame(token, divisionId, only);
  const taken = useTakenGames(token, divisionId, only);
  // A link that was revoked, or is not one, gets nobody back into a game.
  const closed = entry?.revoked === true || (answer?.ok === false && answer.status === 404);

  const resume = ({
    entry: own,
    stored,
  }: {
    entry: TournamentEntry;
    stored: GameReplay | null;
  }) => {
    // Read again: another tab may have gone on with it since this page was opened.
    const latest = stored && storedReplay(own.gameId);
    if (latest) tournament.open(latest, { ...own, token });
    navigate({ name: 'game' }, { replace: true });
    // A game left from the menu is on its report, which is reached from the game.
    if (latest?.state.phase === 'report') navigate({ name: 'report' });
  };

  const setup = entry && !entry.revoked ? entry.setup : null;
  const enoughTeams = setup !== null && setup.teams.length >= 2;
  // A prepared game is started once, and there is no other to start from its link.
  const showSetup =
    enoughTeams &&
    (prepared ? !prepared.started && !unfinished : another || unfinished?.game.phase !== 'game');

  // A game that has started and is not this phone's to go on with is watched.
  const watching = watched ?? (prepared?.started ? prepared.id : undefined);
  if (watching !== undefined && entry && !closed && !unfinished)
    return (
      <WatchedGame
        key={watching}
        token={token}
        gameId={watching}
        slug={entry.slug}
        names={{ tournament: tournamentName, division: divisionName }}
        ownLink={prepared !== null}
        onBack={
          prepared ? undefined : () => navigate({ name: 'scorekeeper', token }, { replace: true })
        }
      />
    );

  const message = () => {
    if (!answer) return <p className={bodyText}>{t('joinLoading')}</p>;
    if (!answer.ok) {
      const { status } = answer;
      if (status === 404) return <p className={bodyText}>{t('joinNotFound')}</p>;
      return (
        <>
          <p className={bodyText}>{t(status === 429 ? 'joinTooMany' : 'organizeUnreachable')}</p>
          <button type="button" className={`${secondaryButton} w-full`} onClick={retry}>
            {t('btnRetry')}
          </button>
        </>
      );
    }
    const { tournament: name, division, revoked } = answer.data;
    return (
      <>
        <p className="break-words font-board text-lg leading-tight">{name}</p>
        <p className={`${bodyText} break-words`}>
          {t('division')}: {division}
        </p>
        {revoked && (
          <p role="alert" className="text-sm">
            {t('joinRevoked')}
          </p>
        )}
        {setup && !enoughTeams && (
          <p className="text-sm">{t(prepared ? 'joinTeamRemoved' : 'joinFewTeams')}</p>
        )}
        {unfinished && tournament.released === unfinished.entry.gameId && (
          <p role="status" className="text-sm">
            {t('joinOtherTab')}
          </p>
        )}
      </>
    );
  };

  return (
    <div className={`${barPageClass} ${showSetup ? '' : 'pb-10'}`}>
      <PageHeader title={t('joinTitle')} />
      <div className={`${showSetup ? pageBody : narrowBody} pb-4`}>
        <SectionCard>{message()}</SectionCard>
        {unfinished && !closed && (
          <SectionCard data-unfinished-game>
            <p className="font-board text-xs uppercase tracking-wide text-chalk/60">
              {t('joinInProgress')}
            </p>
            <p className="break-words font-board text-lg font-bold leading-tight">
              {unfinished.game.config.teams.A.name} {unfinished.game.scores.A} —{' '}
              {unfinished.game.scores.B} {unfinished.game.config.teams.B.name}
            </p>
            <button
              type="button"
              className={`${primaryButton} w-full`}
              // Going back to another game drops the one being played here.
              onClick={() => {
                if (!unfinished.inHand && newGameAsksFirst(current.state)) setConfirmResume(true);
                else resume(unfinished);
              }}
            >
              {t('joinContinue')}
            </button>
          </SectionCard>
        )}
        {taken.map((game) => (
          <SectionCard key={game.gameId} data-taken-game>
            <p className="break-words font-board text-lg font-bold leading-tight">{game.title}</p>
            {game.lost && (
              <>
                <p className="text-sm">{t('watchingOther')}</p>
                <button
                  type="button"
                  className={`${secondaryButton} w-full`}
                  onClick={() => navigate({ name: 'scorekeeper', token, gameId: game.gameId })}
                >
                  {t('watchGame')}
                </button>
              </>
            )}
            <UnsentLists gameId={game.gameId} lists={game.lists} />
          </SectionCard>
        ))}
        {enoughTeams && !prepared && !showSetup && (
          <button
            type="button"
            className={`${secondaryButtonOnPitch} w-full`}
            onClick={() => setAnother(true)}
          >
            {t('joinAnother')}
          </button>
        )}
      </div>
      {showSetup && (
        <TournamentGameSetup
          token={token}
          slug={entry!.slug}
          setup={setup!}
          prepared={prepared}
          names={{ tournament: tournamentName, division: divisionName }}
          // Asked without clearing the answer, so that what was chosen stays.
          onOutdated={() => void load().then((next) => next.ok && setAnswer(next))}
        />
      )}
      {confirmResume && unfinished && (
        <ConfirmLeaveGameDialog
          onCancel={() => setConfirmResume(false)}
          onConfirm={() => {
            setConfirmResume(false);
            resume(unfinished);
          }}
        />
      )}
    </div>
  );
}
