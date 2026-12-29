import { useCallback, useEffect, useMemo, useState } from 'react';
import { replayGame, type GameReplay } from '@scorekeeper/core';
import { useAnswer } from '../hooks/useAnswer';
import { navigate } from '../hooks/useRoute';
import { useT } from '../i18n/useT';
import { useCurrentGame, useTournament } from '../state/gameHooks';
import { newGameAsksFirst } from '../state/newGame';
import type { TournamentEntry } from '../state/tournamentEntries';
import { loadTournamentGame } from '../state/tournamentGameStorage';
import { fetchScorekeeperEntry } from '../state/tournamentsApi';
import { ConfirmLeaveGameDialog } from './ConfirmLeaveGameDialog';
import { PageHeader } from './PageHeader';
import { SectionCard } from './SectionCard';
import { TournamentGameSetup } from './TournamentGameSetup';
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

/** The latest game started here that has not finished, with what it takes to go on with it. */
function useUnfinishedGame(token: string, divisionId: string | undefined) {
  const { state } = useCurrentGame();
  const { entries } = useTournament();
  const entry = [...entries]
    .reverse()
    .find((e) => e.token === token || e.divisionId === divisionId);
  const inHand = entry !== undefined && entry.gameId === state.id;
  // The one in hand is read from memory, which is never behind what is stored.
  const stored = useMemo(
    () => (entry && !inHand ? storedReplay(entry.gameId) : null),
    [entry, inHand],
  );
  if (!entry || entry.left) return null;
  const game = inHand ? state : stored?.state;
  if (!game || game.status === 'finished') return null;
  return { entry, inHand, stored, game };
}

/**
 * What a scorekeeper link opens (/join/<token>): the short setup of a game of its division,
 * and the way back into one already started here, which needs no connection. Like the
 * public page it is not opened from anywhere in the app, so it has no way back, only the
 * menu.
 */
export default function ScorekeeperLinkScreen({ token }: { token: string }) {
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
  const { adopt } = tournament;
  useEffect(() => {
    if (divisionId) adopt(divisionId, token);
  }, [adopt, divisionId, token]);

  const unfinished = useUnfinishedGame(token, divisionId);
  // A link that was revoked, or is not one, gets nobody back into a game.
  const closed = entry?.revoked === true || (answer?.ok === false && answer.status === 404);

  const resume = ({
    entry: own,
    stored,
  }: {
    entry: TournamentEntry;
    stored: GameReplay | null;
  }) => {
    if (stored) tournament.open(stored, { ...own, token });
    navigate({ name: 'game' }, { replace: true });
    // A game left from the menu is on its report, which is reached from the game.
    if (stored?.state.phase === 'report') navigate({ name: 'report' });
  };

  const setup = entry && !entry.revoked ? entry.setup : null;
  const enoughTeams = setup !== null && setup.teams.length >= 2;
  const showSetup = enoughTeams && (another || unfinished?.game.phase !== 'game');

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
        {setup && !enoughTeams && <p className="text-sm">{t('joinFewTeams')}</p>}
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
        {enoughTeams && !showSetup && (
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
