import type { GameListing } from '@scorekeeper/contracts';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAnswer } from '../hooks/useAnswer';
import { useHeartbeat } from '../hooks/useHeartbeat';
import { useLiveGameList } from '../hooks/useLiveGameList';
import { usePreservedScroll } from '../hooks/usePreservedScroll';
import { back, navigate } from '../hooks/useRoute';
import { useT } from '../i18n/useT';
import { formatDayHeading, formatDays } from '../state/dateFormat';
import {
  filterGames,
  gameDays,
  gameSchedule,
  teamsByDivision,
  type GameFilter,
} from '../state/gameList';
import {
  fetchPublicTournament,
  fetchStoredEvents,
  publicGameEventsPath,
  publicGamesLivePath,
} from '../state/tournamentsApi';
import { FollowedGameScreen, FollowMessage } from './FollowedGameScreen';
import { GameListRow } from './GameListRow';
import { HistoryIcon, PlayIcon } from './icons';
import { ListGrid } from './ListGrid';
import { PageHeader } from './PageHeader';
import { SectionCard } from './SectionCard';
import { Refusal } from './tournamentParts';
import { bodyText, fieldLabel, inputClass, listGridItem, pageBody, pageClass } from './ui';

/** Nobody signs in here, so there is no session to run out. */
const noSession = () => {};

/**
 * A tournament's public page (/t/<slug>), for anyone with the link: its games, up to date
 * by themselves, and each one's report (/t/<slug>/games/<gameId>) over them. It only reads,
 * and never asks who is reading.
 *
 * Like a shared report it is not opened from anywhere in the app, so it has no way back,
 * only the menu.
 *
 * There is one connection at a time. A game that goes on is followed by its own, and the
 * list waits without one. A game that is over needs none: its events are asked for at once,
 * from a cache if there is one on the way, and the list goes on underneath to say when they
 * change.
 */
export default function PublicTournamentScreen({
  slug,
  openGame,
}: {
  slug: string;
  /** The game that is open, or null on the list. */
  openGame: string | null;
}) {
  const { t } = useT();
  const load = useCallback(() => fetchPublicTournament(slug), [slug]);
  const { answer, retry } = useAnswer(load, noSession);
  const tournament = answer?.ok ? answer.data : null;

  /** The open game if it is followed live, which it goes on being once it ends. */
  const [followed, setFollowed] = useState<string | null>(null);
  const { games, clockOffsetMs, lost } = useLiveGameList<GameListing>(
    publicGamesLivePath(slug),
    tournament !== null && followed === null,
    retry,
  );
  const listed = games?.find(({ id }) => id === openGame);
  const goesOn = listed?.lastEvent === null ? listed.id : null;
  if (followed !== openGame && followed !== goesOn) setFollowed(goesOn);

  const last = followed === null ? (listed?.lastEvent ?? null) : null;
  const stored = useMemo(
    () =>
      openGame !== null && last !== null ? () => fetchStoredEvents(slug, openGame, last) : null,
    [slug, openGame, last],
  );

  const teams = listed?.summary?.teams;
  const listedNames = useMemo(() => teams && { A: teams.A.name, B: teams.B.name }, [teams]);

  // A connection coming back is a retry nobody had to ask for.
  const unreachable = answer?.ok === false && answer.status !== 404;
  useEffect(() => {
    if (!unreachable) return;
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [unreachable, retry]);

  const covered = openGame !== null && tournament !== null;
  usePreservedScroll(covered);

  const game = () => {
    const onBack = () => back({ name: 'publicTournament', slug });
    if (openGame === null) return null;
    if (followed === null && !listed)
      return (
        <FollowMessage onBack={onBack}>
          {t(games ? 'followNotFound' : lost ? 'liveLost' : 'followWaiting')}
        </FollowMessage>
      );
    return (
      <FollowedGameScreen
        key={openGame}
        gameId={openGame}
        url={publicGameEventsPath(slug, openGame)}
        stored={stored}
        listedStreamUrl={listed?.streamUrl ?? null}
        listedNames={listedNames}
        lost={followed === null && lost}
        onBack={onBack}
      />
    );
  };

  return (
    <>
      {covered && game()}
      <div hidden={covered} className={`${pageClass} pb-10`}>
        <PageHeader title={tournament?.name ?? t('tournamentTitle')} />
        <div className={pageBody}>
          {tournament ? (
            <>
              <SectionCard className="lg:flex lg:items-baseline lg:justify-between lg:gap-6 lg:space-y-0">
                <p className="break-words font-board text-lg leading-tight">{tournament.name}</p>
                <p className={`${bodyText} break-words`}>
                  {[formatDays(tournament.startsOn, tournament.endsOn), tournament.venue]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </SectionCard>
              {lost && (
                <p role="status" className={bodyText}>
                  {t('liveLost')}
                </p>
              )}
              {games && games.length > 0 ? (
                <Games slug={slug} games={games} clockOffsetMs={clockOffsetMs} active={!covered} />
              ) : (
                <SectionCard>
                  <p className={bodyText}>{t(games ? 'publicGamesEmpty' : 'gamesLoading')}</p>
                </SectionCard>
              )}
            </>
          ) : (
            <SectionCard>
              {answer && !answer.ok ? (
                <Refusal status={answer.status} onRetry={retry} notFound={t('publicNotFound')} />
              ) : (
                <p className={bodyText}>{t('tournamentLoading')}</p>
              )}
            </SectionCard>
          )}
        </div>
      </div>
    </>
  );
}

/** The games that pass the filters: the ones being played, and then all of them by day. */
function Games({
  slug,
  games,
  clockOffsetMs,
  active,
}: {
  slug: string;
  games: readonly GameListing[];
  clockOffsetMs: number;
  active: boolean;
}) {
  const { t, lang } = useT();
  const [filter, setFilter] = useState<GameFilter>({});
  const [nowMs, setNowMs] = useState(() => Date.now());
  const tick = useCallback(() => setNowMs(Date.now()), []);
  useHeartbeat(active, tick);
  const atMs = nowMs + clockOffsetMs;

  const allDays = useMemo(() => gameDays(games), [games]);
  const divisions = useMemo(() => teamsByDivision(games), [games]);
  // What was chosen may be gone since, with its last game. A day also goes when it is the
  // only one left, or the games without a time would stay hidden with no way to see them.
  const day = allDays.length > 1 ? allDays.find(({ key }) => key === filter.day)?.key : undefined;
  const division = divisions.find((each) => each.division.id === filter.division)?.division.id;
  const teamsOf = (id: string) => divisions.find((each) => each.division.id === id)?.teams;
  const team =
    filter.team && teamsOf(filter.team.division)?.includes(filter.team.name)
      ? filter.team
      : undefined;
  const passing = filterGames(games, { day, division, team });
  const { playing, days, undated } = gameSchedule(passing, atMs);

  const card = (key: string, title: string, icon: ReactNode, own: readonly GameListing[]) => (
    <SectionCard key={key} data-games={key} title={title} icon={icon} className="!space-y-0">
      <ListGrid>
        {own.map((game) => (
          <li key={game.id} className={`flex ${listGridItem}`}>
            <GameListRow
              game={game}
              atMs={atMs}
              under="day"
              onOpen={() => navigate({ name: 'publicGame', slug, gameId: game.id })}
            />
          </li>
        ))}
      </ListGrid>
    </SectionCard>
  );

  return (
    <>
      <Filters
        days={allDays}
        divisions={divisions}
        filter={{ day, division, team }}
        onChange={setFilter}
      />
      {passing.length === 0 && (
        <SectionCard>
          <p className={bodyText}>{t('filterNoGames')}</p>
        </SectionCard>
      )}
      {playing.length > 0 &&
        card('playing', t('gameInProgress'), <PlayIcon size="w-4 h-4" />, playing)}
      {days.map((day) =>
        card(
          day.key,
          formatDayHeading(day.atMs, lang, day.timeZone),
          <HistoryIcon size="w-4 h-4" />,
          day.games,
        ),
      )}
      {undated.length > 0 &&
        card('undated', t('gameNotStarted'), <HistoryIcon size="w-4 h-4" />, undated)}
    </>
  );
}

/**
 * Which day, division and team to see. A choice of one is not offered. The day has a line of
 * its own on a phone, to be read as the list heads it: three in a row leave no room for names.
 */
function Filters({
  days,
  divisions,
  filter: { day, division, team },
  onChange,
}: {
  days: ReturnType<typeof gameDays>;
  divisions: ReturnType<typeof teamsByDivision>;
  filter: GameFilter;
  onChange: (filter: GameFilter) => void;
}) {
  const { t, lang } = useT();
  const offered = divisions.filter(
    (each) => each.teams.length > 0 && (division === undefined || each.division.id === division),
  );
  // A team is told by its place among these, since its name can be in two divisions.
  const teams = offered.flatMap((each) =>
    each.teams.map((name) => ({ division: each.division.id, name })),
  );
  const chosen = teams.findIndex(
    (each) => each.division === team?.division && each.name === team.name,
  );
  const teamOptions = (id: string) =>
    teams.map(
      (each, i) =>
        each.division === id && (
          <option key={i} value={i}>
            {each.name}
          </option>
        ),
    );
  if (teams.length === 0 && divisions.length < 2 && days.length < 2) return null;

  return (
    <div className="flex flex-wrap gap-3">
      {days.length > 1 && (
        <label className="w-full lg:w-auto lg:min-w-0 lg:flex-1">
          <span className={fieldLabel}>{t('filterDay')}</span>
          <select
            className={inputClass}
            value={day ?? ''}
            onChange={(e) => onChange({ day: e.target.value || undefined, division, team })}
          >
            <option value="">{t('filterAllDays')}</option>
            {/* The first day first, unlike the list: it is a choice, read like a programme. */}
            {[...days].reverse().map(({ key, atMs, timeZone }) => (
              <option key={key} value={key}>
                {formatDayHeading(atMs, lang, timeZone)}
              </option>
            ))}
          </select>
        </label>
      )}
      {divisions.length > 1 && (
        <label className="min-w-0 flex-1">
          <span className={fieldLabel}>{t('division')}</span>
          <select
            className={inputClass}
            value={division ?? ''}
            onChange={(e) => {
              const next = e.target.value || undefined;
              const keepsTeam = next === undefined || team?.division === next;
              onChange({ day, division: next, team: keepsTeam ? team : undefined });
            }}
          >
            <option value="">{t('filterAllDivisions')}</option>
            {divisions.map((each) => (
              <option key={each.division.id} value={each.division.id}>
                {each.division.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {teams.length > 0 && (
        <label className="min-w-0 flex-1">
          <span className={fieldLabel}>{t('filterTeam')}</span>
          <select
            className={inputClass}
            value={chosen === -1 ? '' : chosen}
            onChange={(e) =>
              onChange({
                day,
                division,
                team: e.target.value === '' ? undefined : teams[Number(e.target.value)],
              })
            }
          >
            <option value="">{t('filterAllTeams')}</option>
            {offered.length > 1
              ? offered.map((each) => (
                  <optgroup key={each.division.id} label={each.division.name}>
                    {teamOptions(each.division.id)}
                  </optgroup>
                ))
              : offered.map((each) => teamOptions(each.division.id))}
          </select>
        </label>
      )}
    </div>
  );
}
