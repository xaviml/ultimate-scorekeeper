import type { OrganizerGame } from '@scorekeeper/contracts';
import { useCallback, useState } from 'react';
import { useGameList } from '../hooks/useGameList';
import { useHeartbeat } from '../hooks/useHeartbeat';
import { usePreservedScroll } from '../hooks/usePreservedScroll';
import { back, navigate } from '../hooks/useRoute';
import { useT, type TFunc } from '../i18n/useT';
import { gamesByDivision } from '../state/gameList';
import { gameEventsPath, removeGame } from '../state/tournamentsApi';
import { FollowedGameScreen } from './FollowedGameScreen';
import { GameListRow } from './GameListRow';
import { BinIcon, LinkIcon, PlayersIcon } from './icons';
import { ListGrid } from './ListGrid';
import { PageHeader } from './PageHeader';
import { SectionCard } from './SectionCard';
import { StreamLinkDialog } from './StreamLinkDialog';
import { ConfirmRemoveDialog, Refusal } from './tournamentParts';
import { bodyText, listGridItem, pageBody, pageClass } from './ui';

/** What deleting a game says: the button and the question, which name it once it has teams. */
function deleteTexts({ summary }: OrganizerGame, t: TFunc) {
  if (!summary) return { label: t('btnDeleteGame'), question: t('gameDeleteConfirmNoTeams') };
  const { teams, scores } = summary;
  const match = `${teams.A.name} ${scores.A} — ${scores.B} ${teams.B.name}`;
  return { label: t('gameDelete', { match }), question: t('gameDeleteConfirm', { match }) };
}

function streamLabel({ summary }: OrganizerGame, t: TFunc) {
  if (!summary) return t('streamTitle');
  return t('gameStreamEdit', { match: `${summary.teams.A.name} — ${summary.teams.B.name}` });
}

const rowButton = 'flex min-h-11 flex-1 items-center px-3.5 text-chalk/40 active:scale-95';

/**
 * The live panel: a tournament's games (/organize/<id>/games), by division and up to date
 * by themselves. One of them opens over it (/organize/<id>/games/<gameId>), and the panel
 * waits underneath without a connection of its own.
 */
export function TournamentGames({
  tournamentId,
  openGame,
  onExpired,
}: {
  tournamentId: string;
  /** The game that is open, or null on the panel. */
  openGame: string | null;
  onExpired: () => void;
}) {
  const { t } = useT();
  const active = openGame === null;
  const { games, refused, retry, forget, clockOffsetMs, lost } = useGameList(
    tournamentId,
    active,
    onExpired,
  );
  /** The id, so that the question follows the game: its score may change meanwhile. */
  const [deleting, setDeleting] = useState<string | null>(null);
  const toDelete = games?.find(({ id }) => id === deleting);
  const [linking, setLinking] = useState<string | null>(null);
  const toLink = games?.find(({ id }) => id === linking);
  usePreservedScroll(!active);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const tick = useCallback(() => setNowMs(Date.now()), []);
  useHeartbeat(active && games !== undefined, tick);
  const atMs = nowMs + clockOffsetMs;

  const content = () => {
    if (refused !== null)
      return (
        <SectionCard>
          <Refusal status={refused} onRetry={retry} />
        </SectionCard>
      );
    if (!games || games.length === 0)
      return (
        <SectionCard>
          <p className={bodyText}>{t(games ? 'gamesEmpty' : 'gamesLoading')}</p>
        </SectionCard>
      );
    return gamesByDivision(games, atMs).map(({ division, games: own }) => (
      <SectionCard
        key={division.id}
        data-division-games={division.id}
        title={division.name}
        icon={<PlayersIcon size="w-4 h-4" />}
        className="!space-y-0"
      >
        <ListGrid>
          {own.map((game) => (
            <li key={game.id} className={`flex items-stretch gap-2 ${listGridItem}`}>
              <GameListRow
                game={game}
                atMs={atMs}
                onOpen={() =>
                  navigate({ name: 'tournamentGame', id: tournamentId, gameId: game.id })
                }
              >
                {game.scorekeeper && (
                  <span className="block break-words pt-1.5 text-xs text-chalk/60">
                    {t('gameScorekeeper', { name: game.scorekeeper })}
                  </span>
                )}
              </GameListRow>
              <div className="flex shrink-0 flex-col py-1">
                <button
                  type="button"
                  className={rowButton}
                  aria-label={streamLabel(game, t)}
                  title={streamLabel(game, t)}
                  onClick={() => setLinking(game.id)}
                >
                  <LinkIcon size="w-4 h-4" />
                </button>
                <button
                  type="button"
                  className={rowButton}
                  aria-label={deleteTexts(game, t).label}
                  title={deleteTexts(game, t).label}
                  onClick={() => setDeleting(game.id)}
                >
                  <BinIcon size="w-4 h-4" />
                </button>
              </div>
            </li>
          ))}
        </ListGrid>
      </SectionCard>
    ));
  };

  return (
    <>
      {openGame !== null && (
        <FollowedGameScreen
          key={openGame}
          gameId={openGame}
          url={gameEventsPath(tournamentId, openGame)}
          onBack={() => back({ name: 'tournamentGames', id: tournamentId })}
          onSignedOut={onExpired}
        />
      )}
      <div hidden={!active} className={`${pageClass} pb-10`}>
        <PageHeader
          title={t('gamesTitle')}
          backLabel={t('btnBack')}
          onBack={() => back({ name: 'tournament', id: tournamentId })}
        />
        <div className={pageBody}>
          {lost && refused === null && (
            <p role="status" className={bodyText}>
              {t('liveLost')}
            </p>
          )}
          {content()}
        </div>
        {toLink && (
          <StreamLinkDialog
            key={toLink.id}
            tournamentId={tournamentId}
            game={toLink}
            onExpired={onExpired}
            onClose={() => setLinking(null)}
          />
        )}
        {toDelete && (
          <ConfirmRemoveDialog
            title={t('confirmDeleteGameTitle')}
            question={deleteTexts(toDelete, t).question}
            confirmLabel={t('btnDeleteGame')}
            remove={() => removeGame(tournamentId, toDelete.id)}
            onRemoved={() => {
              forget(toDelete.id);
              setDeleting(null);
            }}
            onExpired={onExpired}
            onClose={() => setDeleting(null)}
          />
        )}
      </div>
    </>
  );
}
