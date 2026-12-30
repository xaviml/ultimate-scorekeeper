import { useEffect, useRef, useState } from 'react';
import { SCOREKEEPER_NAME_MAX, statsConfig, type ScorekeeperEntry } from '@scorekeeper/contracts';
import {
  createInitialState,
  defaultConfig,
  emptyReplay,
  recordAction,
  replayFrom,
  type GameConfig,
  type GameReplay,
  type TeamId,
} from '@scorekeeper/core';
import { navigate } from '../hooks/useRoute';
import { useStartingTime } from '../hooks/useStartingTime';
import { useT } from '../i18n/useT';
import { useCurrentGame, useTournament } from '../state/gameHooks';
import { newGameAsksFirst } from '../state/newGame';
import { startingAtMs, suggestedStartingTime } from '../state/startingTime';
import type { EntryNames } from '../state/tournamentEntries';
import { registerGame } from '../state/tournamentsApi';
import { loadScorekeeperName, saveScorekeeperName } from '../state/uiPreferences';
import { CheckField } from './CheckField';
import { CoinTossSection } from './CoinTossSection';
import { ConfirmLeaveGameDialog } from './ConfirmLeaveGameDialog';
import { ShirtIcon } from './icons';
import { Section } from './Section';
import { TeamColorPicker } from './TeamColorPicker';
import { VenueFields } from './VenueFields';
import {
  bottomBar,
  bottomBarLook,
  errorText,
  fieldLabel,
  hintText,
  inputClass,
  pageBody,
} from './ui';

export type GameSetup = NonNullable<ScorekeeperEntry['setup']>;

const SIDES: TeamId[] = ['A', 'B'];

type Problem = 'joinOffline' | 'joinTooMany' | 'joinChanged' | 'joinGameChanged' | 'joinFailed';

/**
 * The short setup of a game started from a scorekeeper link: only what is decided on the
 * field. The rules are the division's and the teams are its own. A prepared game has its
 * teams and field chosen too, with its own rules. Starting registers the game on our
 * server, which needs a connection, and goes to the game screen.
 */
export function TournamentGameSetup({
  token,
  slug,
  setup: { divisionId, rules, stats, teams },
  prepared,
  names,
  onOutdated,
}: {
  token: string;
  slug: string;
  names: EntryNames;
  setup: GameSetup;
  /** The game the link was made for. Its teams are the two of `setup`, team A first. */
  prepared: ScorekeeperEntry['game'];
  /** The server no longer agrees with what the link said: ask it again. */
  onOutdated: () => void;
}) {
  const { t } = useT();
  const current = useCurrentGame();
  const tournament = useTournament();

  const [scorekeeper, setScorekeeper] = useState(loadScorekeeperName);
  const [picked, setChosen] = useState<Record<TeamId, string>>({ A: '', B: '' });
  const chosen = prepared ? { A: teams[0]!.id, B: teams[1]!.id } : picked;
  /** A colour picked for this game. Without one, it is the team's own. */
  const [colors, setColors] = useState<Partial<Record<TeamId, string>>>({});
  const [venue, setVenue] = useState<Pick<GameConfig, 'fieldNumber' | 'startingTime'>>(() => ({
    fieldNumber: prepared?.field ?? defaultConfig.fieldNumber,
    startingTime: { enabled: false, time: suggestedStartingTime() },
  }));
  const [toss, setToss] = useState<
    Pick<GameConfig, 'startingOffense' | 'startingSide' | 'startingRatio'>
  >(() => ({
    startingOffense: defaultConfig.startingOffense,
    startingSide: defaultConfig.startingSide,
    startingRatio: defaultConfig.startingRatio,
  }));
  const [waterBreaks, setWaterBreaks] = useState(true);
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const start = useStartingTime(venue.startingTime);

  // A registration asked again has to be of the same game, or a lost answer leaves two.
  const pending = useRef<{ key: string; game: GameReplay } | null>(null);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  const teamOf = (side: TeamId) => teams.find((team) => team.id === chosen[side]);
  const nameOf = (side: TeamId) => teamOf(side)?.name ?? t(side === 'A' ? 'teamA' : 'teamB');
  const colorOf = (side: TeamId) =>
    colors[side] ?? teamOf(side)?.color ?? defaultConfig.teams[side].color;

  const missing = !scorekeeper.trim()
    ? t('joinNeedName')
    : !teamOf('A') || !teamOf('B')
      ? t('joinNeedTeams')
      : !start.ready
        ? t('startingTimeInPast')
        : null;

  const submit = async () => {
    const config: GameConfig = {
      ...defaultConfig,
      ...rules,
      waterBreaks: { ...rules.waterBreaks, enabled: rules.waterBreaks.enabled && waterBreaks },
      ...venue,
      ...(prepared && { fieldNumber: prepared.field }),
      ...toss,
      teams: {
        A: { name: nameOf('A'), color: colorOf('A') },
        B: { name: nameOf('B'), color: colorOf('B') },
      },
      ...statsConfig(stats),
      players: { A: teamOf('A')?.players ?? [], B: teamOf('B')?.players ?? [] },
    };
    const key = JSON.stringify([config, chosen]);
    if (pending.current?.key !== key)
      pending.current = {
        key,
        game: recordAction(
          // A prepared game already has its id.
          prepared ? emptyReplay(prepared.id) : replayFrom(createInitialState()),
          {
            type: 'START_GAME',
            config,
            startingAtMs: startingAtMs(config.startingTime),
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          },
          { atMs: Date.now(), control: 1 },
        ),
      };
    const { game } = pending.current;

    setStarting(true);
    setProblem(null);
    const answer = await registerGame(token, game.state.id, {
      scorekeeper: scorekeeper.trim(),
      teams: chosen,
      start: game.events[0],
    });
    if (!here.current) return;
    setStarting(false);

    if (answer.ok && answer.data.ok) {
      saveScorekeeperName(scorekeeper.trim());
      tournament.open(game, {
        gameId: game.state.id,
        token,
        divisionId,
        slug,
        ...names,
        ...(prepared && { ownLink: true }),
      });
      // The game takes this page's place, with setup under it as for any game.
      navigate({ name: 'game' }, { replace: true });
      return;
    }
    if (answer.ok) {
      // A game started on another phone says so once the link is asked again.
      if (!answer.data.ok && answer.data.reason === 'changed')
        setProblem(prepared ? 'joinGameChanged' : 'joinChanged');
      onOutdated();
    } else if (answer.status === 410 || answer.status === 404) onOutdated();
    else if (answer.status === 429) setProblem('joinTooMany');
    else setProblem(answer.status === 0 || answer.status >= 500 ? 'joinOffline' : 'joinFailed');
  };

  return (
    <>
      <div className={`${pageBody} pb-4`}>
        <div className="space-y-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4 lg:space-y-0">
          <Section title={t('matchTitle')} icon={<ShirtIcon size="w-4 h-4" />}>
            <div>
              <label className={fieldLabel} htmlFor="join-name">
                {t('joinName')}
              </label>
              <input
                id="join-name"
                className={inputClass}
                autoComplete="name"
                maxLength={SCOREKEEPER_NAME_MAX}
                value={scorekeeper}
                onChange={(e) => setScorekeeper(e.target.value)}
              />
              <p className={hintText}>{t('joinNameHint')}</p>
            </div>
            {SIDES.map((side) => (
              <div key={side} className={`flex gap-3 ${prepared ? 'items-center' : 'items-end'}`}>
                <TeamColorPicker
                  label={`${t('teamColor')} — ${nameOf(side)}`}
                  color={colorOf(side)}
                  onChange={(color) => setColors((c) => ({ ...c, [side]: color }))}
                  className="shrink-0 h-14 w-14 rounded-lg border border-line"
                />
                <div className="min-w-0 flex-1">
                  {prepared ? (
                    <p data-team={side} className="break-words font-board text-lg font-bold">
                      {nameOf(side)}
                    </p>
                  ) : (
                    <>
                      <label className={fieldLabel} htmlFor={`join-team-${side}`}>
                        {t(side === 'A' ? 'teamA' : 'teamB')}
                      </label>
                      <select
                        id={`join-team-${side}`}
                        className="w-full h-14 rounded-md bg-panel border border-line px-3 font-board text-lg font-bold text-chalk focus:outline-none focus:border-accent"
                        value={teamOf(side)?.id ?? ''}
                        onChange={(e) => {
                          setChosen((c) => ({ ...c, [side]: e.target.value }));
                          setColors((c) => ({ ...c, [side]: undefined }));
                        }}
                      >
                        <option value="" disabled>
                          {t('joinChooseTeam')}
                        </option>
                        {teams.map((team) => (
                          <option
                            key={team.id}
                            value={team.id}
                            disabled={team.id === chosen[side === 'A' ? 'B' : 'A']}
                          >
                            {team.name}
                          </option>
                        ))}
                      </select>
                    </>
                  )}
                </div>
              </div>
            ))}
            <div className="border-t border-line pt-3 space-y-3">
              <VenueFields
                venue={venue}
                onChange={(patch) => setVenue((v) => ({ ...v, ...patch }))}
                start={start}
                fixedField={prepared !== null}
              />
              {!prepared && rules.waterBreaks.enabled && (
                <CheckField
                  variant="switch"
                  label={t('waterBreakTitle')}
                  hint={t('joinWaterHint')}
                  checked={waterBreaks}
                  onChange={setWaterBreaks}
                />
              )}
            </div>
          </Section>
          <CoinTossSection
            toss={toss}
            onChange={(patch) => setToss((c) => ({ ...c, ...patch }))}
            teams={SIDES.map((side) => ({ value: side, label: nameOf(side) }))}
            division={rules.division}
            mixedRule={rules.mixedRule}
          />
        </div>
        <p className={`${hintText} text-center`}>{t('joinPublic')}</p>
      </div>

      <div className={`${bottomBar} ${bottomBarLook}`}>
        <div className="mx-auto flex max-w-2xl items-center gap-3 lg:max-w-6xl">
          <div className="min-w-0 flex-1">
            <p className="truncate font-board text-sm font-bold uppercase">
              {nameOf('A')} <span className="text-chalk/40">vs</span> {nameOf('B')}
            </p>
            {problem ? (
              <p role="alert" className={errorText}>
                {t(problem)}
              </p>
            ) : (
              <p className={`truncate text-xs ${missing ? 'text-signal' : 'text-chalk/60'}`}>
                {missing ??
                  (rules.winConditionsEnabled
                    ? `${t('sumPoints', { n: rules.targetScore })} · ${rules.timeLimitMinutes} ${t('unitMin')}`
                    : t('sumNoLimit'))}
              </p>
            )}
          </div>
          <button
            type="button"
            className="shrink-0 rounded-lg bg-accent px-5 py-3 font-board text-base font-bold text-panel active:scale-[0.99] disabled:opacity-40 disabled:active:scale-100"
            disabled={missing !== null || starting}
            onClick={() => {
              if (newGameAsksFirst(current.state)) setConfirmLeave(true);
              else void submit();
            }}
          >
            {t(starting ? 'joinStarting' : 'startGame')}
          </button>
        </div>
      </div>

      {confirmLeave && (
        <ConfirmLeaveGameDialog
          onCancel={() => setConfirmLeave(false)}
          onConfirm={() => {
            setConfirmLeave(false);
            void submit();
          }}
        />
      )}
    </>
  );
}
