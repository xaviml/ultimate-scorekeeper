import { useEffect, useState } from 'react';
import { useT } from '../i18n/useT';
import {
  defaultConfig,
  ratioGenderCheckAvailable,
  rosterTeams,
  statsTrackingEnabled,
  uid,
} from '@scorekeeper/core';
import type {
  GameConfig,
  Gender,
  LineGenderCheck,
  PlayerInfo,
  SavedLine,
  SavedTeam,
  SavedTemplate,
  TeamId,
} from '@scorekeeper/core';
import { useFieldDrafts } from '../hooks/useFieldDrafts';
import { useGame, useGameDispatch } from '../state/gameHooks';
import { isHalfScoreValid } from '../state/gameRules';
import {
  deleteTeam,
  loadSavedTeams,
  saveTeam,
  saveTeamLines,
  subscribeSavedTeams,
} from '../state/rosterStorage';
import { syncFormTeams } from '../state/savedTeamSync';
import {
  BEACH_TEMPLATE,
  GRASS_TEMPLATE,
  applyTemplate,
  deleteTemplate,
  extractTemplateSettings,
  loadSavedTemplates,
  saveTemplate,
} from '../state/templates';
import { AppMenu } from './AppMenu';
import { CheckField } from './CheckField';
import { ConfirmDeleteTemplateDialog } from './ConfirmDeleteTemplateDialog';
import {
  ChevronRightIcon,
  CoinIcon,
  MenuIcon,
  PlayersIcon,
  PlusIcon,
  SetupIcon,
  ShirtIcon,
  StatsIcon,
} from './icons';
import { GameRulesForm, type OpenRuleSections } from './GameRulesForm';
import { NumberField } from './NumberField';
import { SavedLinesEditor } from './SavedLinesEditor';
import { RosterImportDialog } from './RosterImportDialog';
import { SaveTemplateDialog } from './SaveTemplateDialog';
import { Section } from './Section';
import { TeamColorPicker } from './TeamColorPicker';
import { TeamNameCombobox } from './TeamNameCombobox';
import { TeamRosterDialog } from './TeamRosterDialog';
import { AppLogo } from './AppLogo';
import { Segmented, type SegmentOption } from './Segmented';
import { errorText, fieldLabel, hintText, inputClass, pillClass } from './ui';

const PREDEFINED_TEMPLATES = {
  grass: GRASS_TEMPLATE,
  beach: BEACH_TEMPLATE,
} as const;

/** "HH:MM" for the next quarter-hour strictly after `date` (10:55→11:00, 10:31→10:45, 11:00→11:15). */
function suggestedStartingTime(date: Date = new Date()): string {
  const totalMinutes = date.getHours() * 60 + date.getMinutes();
  const nextQuarter = (Math.floor(totalMinutes / 15) * 15 + 15) % (24 * 60);
  const h = Math.floor(nextQuarter / 60);
  const m = nextQuarter % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** The instant a configured "HH:MM" falls on today, on this phone's clock; null if it isn't a time. */
function todayAt(time: string, nowMs: number): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!match) return null;
  return new Date(nowMs).setHours(Number(match[1]), Number(match[2]), 0, 0);
}

/** Whole minutes from now until a configured "HH:MM" today, rounded up; null if not ahead. */
function minutesUntil(time: string, nowMs: number): number | null {
  const ms = (todayAt(time, nowMs) ?? nowMs) - nowMs;
  return ms > 0 ? Math.ceil(ms / 60000) : null;
}

/** Whether a configured "HH:MM" starting time is still ahead of the current time (today). */
function startingTimeIsFuture(time: string): boolean {
  return minutesUntil(time, Date.now()) !== null;
}

const DIVISION_LABEL = {
  open: 'divisionOpen',
  women: 'divisionWomen',
  mixed: 'divisionMixed',
} as const;

export default function ConfigScreen() {
  const { t } = useT();
  const dispatch = useGameDispatch();
  const state = useGame();
  // BACK_TO_CONFIG seeds state.config with the just-finished game's config (a
  // fresh app load or reload always resets it to the defaultConfig singleton
  // instead, see GameContext) — so a referential check tells apart "coming back
  // from a game, prefill for a quick edit" from "starting clean, blank the names".
  // A fresh start also defaults to the Grass template — the common case — rather
  // than forcing every volunteer to pick it by hand.
  const startingFresh = state.config === defaultConfig;
  const [cfg, setCfg] = useState<GameConfig>(() =>
    startingFresh
      ? {
          ...defaultConfig,
          ...GRASS_TEMPLATE,
          teams: {
            A: { ...defaultConfig.teams.A, name: '' },
            B: { ...defaultConfig.teams.B, name: '' },
          },
          // Pre-filled and ready the moment the checkbox is ticked, so the volunteer
          // never has to hand-compute the next quarter-hour themselves.
          startingTime: { enabled: false, time: suggestedStartingTime() },
        }
      : // Coming back to config (e.g. BACK_TO_CONFIG) carries over the previous
        // game's startingTime verbatim. If that time has already passed, refresh
        // it to the next quarter-hour rather than showing (and blocking on) a
        // clock time that's now in the past.
        state.config.startingTime.enabled && !startingTimeIsFuture(state.config.startingTime.time)
        ? {
            ...state.config,
            startingTime: { ...state.config.startingTime, time: suggestedStartingTime() },
          }
        : state.config,
  );
  // This screen mounts fresh every time the phase becomes 'config' — from the
  // report's top or bottom "New game" buttons, or from the dashboard's own
  // "back to setup" before a game starts — and the page may still be scrolled
  // from whichever screen led here. Landing anywhere but the top reads as a
  // half-loaded form.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  const [savedTeams, setSavedTeams] = useState<SavedTeam[]>(() => loadSavedTeams());
  // The Teams page (/teams) writes the store while this screen sits mounted under it,
  // so the combobox's list follows every write, and a replace from that page also
  // brings the form's own saved teams up to date (see syncFormTeams). The same sync
  // runs once on mount, for edits made there while this screen was not mounted.
  useEffect(() => {
    setCfg((c) => syncFormTeams(c, loadSavedTeams()));
    return subscribeSavedTeams((change) => {
      const stored = loadSavedTeams();
      setSavedTeams(stored);
      if (change.replaced) setCfg((c) => syncFormTeams(c, stored, change.renames));
    });
  }, []);
  // The header menu. Match history and the guides behind it are pages of their own
  // (/history, /guide, /guide/advanced) that App opens over this screen, keeping it
  // mounted underneath so everything already typed into the form is still there when
  // the volunteer comes back.
  const [showMenu, setShowMenu] = useState(false);
  // "Now", for the scheduled start's countdown. It only needs to move while a start
  // time is set, and half a minute is fine-grained enough for a figure in minutes.
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!cfg.startingTime.enabled) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [cfg.startingTime.enabled, cfg.startingTime.time]);
  // Which team's roster sheet is open, from its row in the Teams card.
  const [rosterTeam, setRosterTeam] = useState<TeamId | null>(null);
  // Which of the rule sections are unfolded. All start folded to their one-line
  // summaries: the rules are set once a tournament and then only glanced at.
  const [openRules, setOpenRules] = useState<OpenRuleSections>({
    win: false,
    half: false,
    timeouts: false,
    water: false,
  });
  const removeSavedTeam = (name: string) => {
    deleteTeam(name);
    setSavedTeams((prev) => prev.filter((t) => t.name !== name));
  };

  const [savedTemplates, setSavedTemplates] = useState<SavedTemplate[]>(() => loadSavedTemplates());
  // Grass is always the dropdown's starting selection — there's no "none" option,
  // since every field already has a sensible value and can just be overwritten.
  const [selectedTemplateKey, setSelectedTemplateKey] = useState('predefined:grass');
  const [showSaveTemplate, setShowSaveTemplate] = useState(false);
  const [pendingDeleteTemplate, setPendingDeleteTemplate] = useState<string | null>(null);
  // Which team's roster the importer is open for, or null.
  const [importingTeam, setImportingTeam] = useState<TeamId | null>(null);

  // What is being typed into the number fields and the rules form, until it is finished.
  const drafts = useFieldDrafts();

  const applyTemplateChoice = (key: string) => {
    setSelectedTemplateKey(key);
    // A template rewrites these fields wholesale, so any half-typed value in one
    // of them is stale — drop the drafts rather than let them mask the new value.
    drafts.clear();
    if (key === 'predefined:grass') setCfg((c) => applyTemplate(c, PREDEFINED_TEMPLATES.grass));
    else if (key === 'predefined:beach')
      setCfg((c) => applyTemplate(c, PREDEFINED_TEMPLATES.beach));
    else if (key.startsWith('custom:')) {
      const name = key.slice('custom:'.length);
      const template = savedTemplates.find((t) => t.name === name);
      if (template) setCfg((c) => applyTemplate(c, template.settings));
    }
  };
  const selectedCustomName = selectedTemplateKey.startsWith('custom:')
    ? selectedTemplateKey.slice('custom:'.length)
    : null;

  const normalizeTeamName = (n: string) => n.trim().toLowerCase();
  const isSavedTeamName = (name: string) =>
    savedTeams.some((team) => normalizeTeamName(team.name) === normalizeTeamName(name));

  const set = <K extends keyof GameConfig>(key: K, value: GameConfig[K]) =>
    setCfg((c) => ({ ...c, [key]: value }));
  /**
   * Division and mixed-rule are the only two fields `ratioGenderCheckAvailable`
   * reads, so both setters route through here: whichever one moves, if that flips
   * whether `'gameRatio'` is even an option, the gender check follows it — landing
   * on the default the option's availability implies rather than being left on a
   * value the dropdown no longer offers. `'fixed'` is a split named independently
   * of any ratio, so it rides through untouched either way.
   */
  const setDivisionOrMixedRule = (
    patch: Pick<GameConfig, 'division'> | Pick<GameConfig, 'mixedRule'>,
  ) =>
    setCfg((c) => {
      const next = { ...c, ...patch };
      const wasAvailable = ratioGenderCheckAvailable(c.division, c.mixedRule);
      const nowAvailable = ratioGenderCheckAvailable(next.division, next.mixedRule);
      if (wasAvailable === nowAvailable || c.lines.genderCheck === 'fixed') return next;
      return {
        ...next,
        lines: { ...next.lines, genderCheck: nowAvailable ? 'gameRatio' : 'none' },
      };
    });
  /**
   * Changing the detail always clears the scope: `trackedTeam` is null for both
   * "no roster at all" and "both rosters", so there is nothing to preserve across a
   * switch — the scope dropdown is right underneath, and both teams is the wider,
   * safer landing place. The feature flags below are deliberately left alone: they
   * are visible on the same screen, so silently rewriting them on a mode change is
   * the surprising behaviour, not keeping them.
   */
  const setStatsMode = (mode: GameConfig['statsMode']) => {
    if (mode !== 'none') setStatsDetail(mode);
    setCfg((c) => ({ ...c, statsMode: mode, trackedTeam: null }));
  };
  // The detail the Statistics switch turns back on to: whichever was last picked
  // this visit, Team the first time. Off is `statsMode: 'none'`, so the choice itself
  // is not in the config while the switch is off — this is what remembers it.
  const [statsDetail, setStatsDetail] = useState<'teams' | 'players'>(() =>
    cfg.statsMode === 'players' ? 'players' : 'teams',
  );
  /**
   * `cfg.lines.saved` holds one team's lines, so moving the tracked team has to swap
   * them for that team's — otherwise Ravens' lines would follow the pointer onto
   * Foxes. Read from the store rather than kept per team in cfg: the store is where
   * they live between games anyway, and a team with no entry yet correctly has none.
   */
  const setTrackedTeam = (id: TeamId | null) =>
    setCfg((c) => {
      // Following both teams has no single team's lines to hold, and line tracking
      // is off there anyway (see showLines) — the list is left as it is so picking
      // the team back brings its lines with it.
      if (id === null) return { ...c, trackedTeam: null };
      const name = c.teams[id].name.trim();
      const stored = savedTeams.find((s) => normalizeTeamName(s.name) === normalizeTeamName(name));
      return { ...c, trackedTeam: id, lines: { ...c.lines, saved: stored?.lines ?? [] } };
    });
  const setTeam = (id: TeamId, patch: Partial<GameConfig['teams'][TeamId]>) =>
    setCfg((c) => ({ ...c, teams: { ...c.teams, [id]: { ...c.teams[id], ...patch } } }));
  const selectSavedTeam = (id: TeamId, team: SavedTeam) =>
    setCfg((c) => ({
      ...c,
      teams: { ...c.teams, [id]: { name: team.name, color: team.color } },
      players: { ...c.players, [id]: team.players.map((p) => ({ ...p, id: uid() })) },
      // The lines come with the roster they are made of — but only for the team
      // whose lines are the ones being tracked, since cfg holds a single list.
      ...(c.trackedTeam === id ? { lines: { ...c.lines, saved: team.lines ?? [] } } : {}),
    }));
  // Editing a name keeps the roster: turning a loaded "Ravens" into "Ravens B" is
  // the common way to build a second squad out of the first. Emptying the box is
  // different — the team is gone, and its players (and, for the followed team, its
  // predefined lines) go with it, so whatever is typed next starts from an empty
  // roster rather than inheriting the last team's. The saved "Ravens" is untouched
  // either way — the store is only written by addSavedTeam below and by the roster
  // sync once a game starts.
  const changeTeamName = (id: TeamId, name: string) =>
    setCfg((c) => {
      const teams = { ...c.teams, [id]: { ...c.teams[id], name } };
      if (name.trim() !== '') return { ...c, teams };
      return {
        ...c,
        teams,
        players: { ...c.players, [id]: [] },
        ...(c.trackedTeam === id ? { lines: { ...c.lines, saved: [] } } : {}),
      };
    });
  // "Add <name> as a new team" writes to the saved-teams store there and then,
  // with whatever name, colour and roster the form currently holds, instead of
  // waiting for START_GAME. So a team can be set up (and reused next time) even
  // if this game never gets played.
  const addSavedTeam = (id: TeamId, name: string) => {
    saveTeam({
      name,
      color: cfg.teams[id].color,
      players: cfg.players[id],
      ...(cfg.trackedTeam === id ? { lines: cfg.lines.saved } : {}),
    });
    setSavedTeams(loadSavedTeams());
    setTeam(id, { name });
  };
  // Every roster edit is written back to the saved-teams store immediately, so a
  // roster survives the combobox being switched to another team and back — that
  // reload reads from the store, and waiting for START_GAME to write meant it
  // still held the roster as it was when the team was first saved (usually
  // empty). Only teams already in the store are synced: a name that was never
  // added stays local until "add as a new team" or the game start says otherwise.
  const setPlayers = (id: TeamId, players: PlayerInfo[]) => {
    setCfg((c) => ({ ...c, players: { ...c.players, [id]: players } }));
    const name = cfg.teams[id].name.trim();
    if (!isSavedTeamName(name)) return;
    saveTeam({ name, color: cfg.teams[id].color, players });
    setSavedTeams(loadSavedTeams());
  };
  const addPlayer = (id: TeamId, number: string, name: string) =>
    setPlayers(id, [...cfg.players[id], { id: uid(), number: number.trim(), name: name.trim() }]);
  const removePlayer = (id: TeamId, playerId: string) =>
    setPlayers(
      id,
      cfg.players[id].filter((p) => p.id !== playerId),
    );
  // A marking is a roster edit like any other, so it goes through setPlayers and is
  // written back to the saved team for free — which is the point: a squad's markings
  // are typed once and inherited by every game of the tournament.
  const setGender = (id: TeamId, playerId: string, gender: Gender | null) =>
    setPlayers(
      id,
      cfg.players[id].map((p) => (p.id === playerId ? { ...p, gender: gender ?? undefined } : p)),
    );
  const setLines = (patch: Partial<GameConfig['lines']>) =>
    setCfg((c) => ({ ...c, lines: { ...c.lines, ...patch } }));
  /**
   * Exactly `setPlayers`' bargain, for the same reason: the edit always lands in cfg,
   * and is written through to the store only for a team that is already in it. A team
   * that has never been saved keeps its lines locally until "add as a new team" or the
   * kickoff sync puts it there (see GameContext).
   */
  const setSavedLines = (lines: SavedLine[]) => {
    setLines({ saved: lines });
    const name = linesTeamName.trim();
    if (!isSavedTeamName(name)) return;
    saveTeamLines(name, lines);
    setSavedTeams(loadSavedTeams());
  };

  const teamsReady = cfg.teams.A.name.trim() !== '' && cfg.teams.B.name.trim() !== '';
  const duplicateTeamNames =
    teamsReady && normalizeTeamName(cfg.teams.A.name) === normalizeTeamName(cfg.teams.B.name);
  const halfScoreValid = isHalfScoreValid(cfg);
  const startingTimeReady =
    !cfg.startingTime.enabled || startingTimeIsFuture(cfg.startingTime.time);
  const canStart = teamsReady && !duplicateTeamNames && halfScoreValid && startingTimeReady;
  const minutesToStart = cfg.startingTime.enabled
    ? minutesUntil(cfg.startingTime.time, nowMs)
    : null;
  const startsIn =
    minutesToStart === null
      ? null
      : minutesToStart < 60
        ? `${minutesToStart} ${t('unitMin')}`
        : minutesToStart % 60 === 0
          ? `${Math.floor(minutesToStart / 60)} h`
          : `${Math.floor(minutesToStart / 60)} h ${minutesToStart % 60} ${t('unitMin')}`;

  // The Start bar: the headline rules, or the first thing holding the start up and a
  // way to it. The full wording of each problem sits at its field; the bar names it.
  const startSummary = [
    t(DIVISION_LABEL[cfg.division]),
    ...(cfg.winConditionsEnabled
      ? [t('sumPoints', { n: cfg.targetScore }), `${cfg.timeLimitMinutes} ${t('unitMin')}`]
      : [t('sumNoLimit')]),
  ].join(' · ');
  const goTo = (id: string) =>
    requestAnimationFrame(() =>
      document.getElementById(id)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }),
    );
  const startProblem = !teamsReady
    ? { text: t('teamsRequired'), go: () => goTo('setup-match') }
    : duplicateTeamNames || !startingTimeReady
      ? { text: t('startFix', { section: t('matchTitle') }), go: () => goTo('setup-match') }
      : !halfScoreValid
        ? {
            text: t('startFix', { section: t('halfTimeTitle') }),
            go: () => {
              setOpenRules((o) => ({ ...o, half: true }));
              goTo('setup-half');
            },
          }
        : null;

  const statsModeHintKey =
    cfg.statsMode === 'players' ? 'statsModePlayersHint' : 'statsModeTeamsHint';
  // The two teams as segments, by name (or "Team 1/2" before they have one) — how
  // the coin toss and "Players of" are answered. Drawn like every other choice on
  // the screen: the team colours stay in the Teams card.
  const teamOptions: (SegmentOption<TeamId> & { label: string })[] = (['A', 'B'] as TeamId[]).map(
    (id) => ({
      value: id,
      label: cfg.teams[id].name.trim() || t(id === 'A' ? 'teamA' : 'teamB'),
    }),
  );
  const rosters = rosterTeams(cfg);
  /** "14 players · 6 FMP / 8 MMP" — the split only once anyone is marked. */
  const rosterSummary = (players: PlayerInfo[]) => {
    if (players.length === 0) return t('rosterEmpty');
    const count =
      players.length === 1 ? t('rosterCountOne') : t('rosterCount', { n: players.length });
    const female = players.filter((p) => p.gender === 'female').length;
    const male = players.filter((p) => p.gender === 'male').length;
    return female + male === 0 ? count : `${count} · ${t('rosterSplit', { female, male })}`;
  };
  const showRoster = rosters.length > 0;
  // Line tracking follows a single roster, so the section only exists where one team
  // is followed — see lineTrackingEnabled, which is the same rule at runtime.
  const showLines = cfg.statsMode === 'players' && cfg.trackedTeam !== null;
  const linesTeamName = showLines
    ? cfg.teams[cfg.trackedTeam!].name.trim() || t(cfg.trackedTeam === 'A' ? 'teamA' : 'teamB')
    : '';
  // The predefined lines belong to the saved team, so they are read from the store
  // rather than from cfg: renaming the team in the form must not appear to move them.
  const genderCheckHintKey = {
    none: 'lineGenderCheckNoneHint',
    gameRatio: 'lineGenderCheckRatioHint',
    fixed: 'lineGenderCheckFixedHint',
  }[cfg.lines.genderCheck] as
    'lineGenderCheckNoneHint' | 'lineGenderCheckRatioHint' | 'lineGenderCheckFixedHint';
  // The ratio hint spells the split out, so it needs the numbers the rule comes to.
  const genderCheckVars =
    cfg.lines.genderCheck === 'gameRatio'
      ? {
          size: cfg.lineSize,
          female: Math.ceil(cfg.lineSize / 2),
          male: cfg.lineSize - Math.ceil(cfg.lineSize / 2),
        }
      : undefined;

  return (
    <div className="min-h-dvh bg-pitch text-chalk px-4 pt-4 max-w-2xl mx-auto space-y-4">
      {/* The language picker sits back beside the menu button now that the guide
          chip is gone. It had been moved to a full-width row of its own precisely
          because that chip needed the room — with one control left there is no row
          to justify, and an all-but-empty one under the title read as a gap. */}
      <header className="flex items-start justify-between gap-2 pt-2">
        {/* The wordmark: the logo beside the name set in two capitalised lines —
            `w-min` puts each word on its own line whatever the language. */}
        <h1 className="flex items-center gap-3 font-board text-xl font-bold uppercase tracking-wide leading-[0.95]">
          <AppLogo />
          <span className="w-min">{t('appTitle')}</span>
        </h1>
        <div className="flex items-center gap-2 flex-shrink-0">
          {/* The ⓘ that used to sit here opened one dialog and said so; the menu it
              became holds that dialog plus the things the setup screen had no door
              to — the archive of past games, and both guides. Same control, same
              corner, as the game screen's menu. */}
          <button
            type="button"
            className="rounded-md bg-panel border border-line w-8 h-8 text-chalk/70 flex items-center justify-center"
            aria-label={t('menuTitle')}
            onClick={() => setShowMenu(true)}
          >
            <MenuIcon size="w-5 h-5" />
          </button>
        </div>
      </header>

      <AppMenu open={showMenu} onClose={() => setShowMenu(false)} newGame={false} />

      {/* First, because what follows depends on it: the coin toss asks the ratio
          only for mixed with ABBA, and the template sets the rules below. */}
      <Section
        title={t('setupTitle')}
        icon={<SetupIcon size="w-4 h-4" />}
        action={
          <button
            type="button"
            className="-my-1 shrink-0 h-8 rounded-md px-2 text-xs border border-line text-accent font-board font-semibold flex items-center gap-1 active:bg-pitch"
            onClick={() => setShowSaveTemplate(true)}
          >
            <PlusIcon size="w-3.5 h-3.5" />
            {t('saveAsTemplateBtn')}
          </button>
        }
      >
        {/* Templates as chips: the built-in two, then the saved ones (saving another is
            the heading's corner button). Picking one rewrites the rules below. */}
        <div>
          <span id="template-label" className={fieldLabel}>
            {t('templateSelectLabel')}
          </span>
          <div role="radiogroup" aria-labelledby="template-label" className="flex flex-wrap gap-2">
            {[
              { key: 'predefined:grass', name: t('templateGrassName') },
              { key: 'predefined:beach', name: t('templateBeachName') },
              ...savedTemplates.map((template) => ({
                key: `custom:${template.name}`,
                name: template.name,
              })),
            ].map(({ key, name }) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={selectedTemplateKey === key}
                data-value={key}
                className={`${pillClass(selectedTemplateKey === key)} h-9 font-board font-semibold`}
                onClick={() => applyTemplateChoice(key)}
              >
                {name}
              </button>
            ))}
          </div>
          {selectedCustomName && (
            <button
              type="button"
              className="pt-2 text-xs text-chalk/50 underline"
              onClick={() => setPendingDeleteTemplate(selectedCustomName)}
            >
              {t('btnDeleteTemplate')}
            </button>
          )}
        </div>

        <Segmented
          label={t('division')}
          value={cfg.division}
          options={[
            { value: 'open', label: t('divisionOpen') },
            { value: 'women', label: t('divisionWomen') },
            { value: 'mixed', label: t('divisionMixed') },
          ]}
          onChange={(division) => setDivisionOrMixedRule({ division })}
        />

        {/* What matters about the mixed ratio is only whether the app calls it: ABBA
            (stored as mixedRule 'A') is announced point by point; off ('B') leaves
            it to the teams, however they settle it. */}
        {cfg.division === 'mixed' && (
          <CheckField
            variant="switch"
            label={t('ratioAbbaLabel')}
            hint={t(cfg.mixedRule === 'A' ? 'ratioAbbaOnHint' : 'ratioAbbaOffHint')}
            checked={cfg.mixedRule === 'A'}
            onChange={(on) => setDivisionOrMixedRule({ mixedRule: on ? 'A' : 'B' })}
          />
        )}
      </Section>

      {/* The matchup first: the one thing set every game, laid out like the
          scoreboard it is about to become — each team's colour as a large tile,
          the name beside it in board type, "vs" between them — then where and when. */}
      <Section id="setup-match" title={t('matchTitle')} icon={<ShirtIcon size="w-4 h-4" />}>
        {(['A', 'B'] as TeamId[]).map((id) => (
          <div key={id}>
            {id === 'B' && (
              <div
                aria-hidden="true"
                className="flex items-center gap-3 pb-3 font-board text-xs font-bold tracking-widest text-chalk/40"
              >
                <span className="h-px flex-1 bg-line" />
                VS
                <span className="h-px flex-1 bg-line" />
              </div>
            )}
            <div className="flex items-end gap-3">
              <TeamColorPicker
                label={`${t('teamColor')} — ${cfg.teams[id].name}`}
                color={cfg.teams[id].color}
                onChange={(color) => setTeam(id, { color })}
                className="shrink-0 h-14 w-14 rounded-lg border border-line flex items-center justify-center"
              />
              <div className="flex-1 min-w-0">
                <label className={fieldLabel}>{id === 'A' ? t('teamA') : t('teamB')}</label>
                <TeamNameCombobox
                  label={id === 'A' ? t('teamA') : t('teamB')}
                  value={cfg.teams[id].name}
                  savedTeams={savedTeams}
                  otherTeamName={cfg.teams[id === 'A' ? 'B' : 'A'].name}
                  onChangeText={(name) => changeTeamName(id, name)}
                  onSelectTeam={(team) => selectSavedTeam(id, team)}
                  onAddAsNewTeam={(name) => addSavedTeam(id, name)}
                  onDeleteTeam={removeSavedTeam}
                  maxLength={40}
                  inputClassName="w-full h-14 rounded-md bg-panel border border-line px-3 font-board text-xl font-bold tracking-wide text-chalk placeholder:text-chalk/30 focus:outline-none focus:border-accent"
                />
              </div>
            </div>
            {/* The roster lives with its team: always editable, whatever the
                statistics are set to, in a sheet so a squad of twenty doesn't push
                the rest of the page down. Indented to sit under the name, and only
                once there is a team — typed or picked — for it to belong to. */}
            {cfg.teams[id].name.trim() !== '' && (
              <button
                type="button"
                data-roster-team={id}
                className="ml-[4.25rem] mt-1.5 flex max-w-[calc(100%-4.25rem)] items-center gap-2 py-1 text-left active:opacity-70"
                onClick={() => setRosterTeam(id)}
              >
                <span className="shrink-0 text-accent">
                  <PlayersIcon size="w-4 h-4" />
                </span>
                {/* Two lines, so a full squad's count and split never get cut off. */}
                <span className="min-w-0 flex flex-col leading-tight">
                  <span className="font-board text-sm font-semibold text-accent">
                    {t('playersTitle')}
                  </span>
                  <span className="truncate text-xs text-chalk/60">
                    {rosterSummary(cfg.players[id])}
                  </span>
                </span>
                <span className="shrink-0 text-chalk/40">
                  <ChevronRightIcon size="w-3.5 h-3.5" />
                </span>
              </button>
            )}
          </div>
        ))}
        {duplicateTeamNames && <p className={errorText}>{t('duplicateTeamNames')}</p>}
        <div className="border-t border-line pt-3 space-y-3">
          <div>
            <label className={fieldLabel}>{t('fieldNumber')}</label>
            <input
              className={inputClass}
              maxLength={20}
              value={cfg.fieldNumber}
              onChange={(e) => set('fieldNumber', e.target.value)}
            />
          </div>

          <CheckField
            variant="switch"
            label={t('startingTimeEnabled')}
            checked={cfg.startingTime.enabled}
            onChange={(v) => set('startingTime', { ...cfg.startingTime, enabled: v })}
          />
          {cfg.startingTime.enabled && (
            <div>
              <label className={fieldLabel}>{t('startingTimeLabel')}</label>
              <input
                type="time"
                className={inputClass}
                value={cfg.startingTime.time}
                onChange={(e) => set('startingTime', { ...cfg.startingTime, time: e.target.value })}
              />
              {!startingTimeReady && <p className={errorText}>{t('startingTimeInPast')}</p>}
              {/* How far away it is, so 14:00 typed for 16:00 is caught here rather
                than when the countdown looks odd. */}
              {startsIn !== null && <p className={hintText}>{t('startsIn', { d: startsIn })}</p>}
            </div>
          )}
        </div>
      </Section>

      {/* After the teams, which it asks about, and after Game setup, since its ratio
          question depends on the division and ABBA. Answered with the captains in
          front of you, so the choices are the teams by name. */}
      <Section title={t('coinToss')} icon={<CoinIcon size="w-4 h-4" />}>
        <p className={hintText}>{t('coinTossHelp')}</p>
        <Segmented
          label={t('startingOffense')}
          value={cfg.startingOffense}
          options={teamOptions}
          onChange={(v) => set('startingOffense', v)}
        />
        <Segmented
          label={t('startingSide')}
          value={cfg.startingSide}
          options={teamOptions}
          onChange={(v) => set('startingSide', v)}
        />
        {cfg.division === 'mixed' && cfg.mixedRule === 'A' && (
          <Segmented
            label={t('startingRatio')}
            value={cfg.startingRatio}
            options={[
              { value: 'female', label: t('ratioFemale') },
              { value: 'male', label: t('ratioMale') },
            ]}
            onChange={(v) => set('startingRatio', v)}
          />
        )}
      </Section>

      <GameRulesForm
        rules={cfg}
        onChange={(update) => setCfg((c) => ({ ...c, ...update(c) }))}
        drafts={drafts}
        open={openRules}
        onToggle={(section) => setOpenRules((o) => ({ ...o, [section]: !o[section] }))}
      />

      {/* What this game records on top of the score. Last, because nothing above
          depends on it — the rosters live with their teams. */}
      {/* Off by default, like a section that can be switched off: off is the plain
          score-only game (statsMode 'none'), and the choice below is then only how
          much detail — a team, or a named player. */}
      <Section
        title={t('statsTitle')}
        icon={<StatsIcon size="w-4 h-4" />}
        enabled={{
          checked: cfg.statsMode !== 'none',
          onChange: (on) => setStatsMode(on ? statsDetail : 'none'),
          label: t('statsEnabled'),
        }}
      >
        <Segmented
          label={t('statsModeLabel')}
          value={cfg.statsMode === 'players' ? 'players' : 'teams'}
          options={[
            { value: 'teams', label: t('statsModeTeams') },
            { value: 'players', label: t('statsModePlayers') },
          ]}
          onChange={setStatsMode}
          hint={t(statsModeHintKey)}
        />
        {/* Which rosters, once there are players to name. "Both teams" is the value
            `trackedTeam: null` carries here — the same null that means "no roster at
            all" in the other modes, which is why nothing tries to remember it. */}
        {/* A dropdown, not segments: two team names and "Both teams" side by side
            would cut long names off. */}
        {cfg.statsMode === 'players' && (
          <div>
            <label className={fieldLabel}>{t('trackedTeamLabel')}</label>
            <select
              className={inputClass}
              value={cfg.trackedTeam ?? 'both'}
              onChange={(e) =>
                setTrackedTeam(e.target.value === 'both' ? null : (e.target.value as TeamId))
              }
            >
              {teamOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
              <option value="both">{t('trackedTeamBoth')}</option>
            </select>
          </div>
        )}
        {/* A followed roster that is still empty gets a quiet suggestion, not a
            warning: players can just as well be added once the game is underway. */}
        {rosters
          .filter((id) => cfg.teams[id].name.trim() !== '' && cfg.players[id].length === 0)
          .map((id) => (
            <p key={id} className={hintText}>
              {t('rosterMissingNudge', { team: teamOptions.find((o) => o.value === id)!.label })}
            </p>
          ))}
        {/* What this game records, on top of the detail above. Each is opt-in for the
            same reason line tracking is: the volunteer who wants goals and assists for
            a tournament has no use for the most frequent button on the action row, and
            the coach tracking lines may not want a dialog after every goal. Nothing is
            offered where the detail above has no answer for it. */}
        {statsTrackingEnabled(cfg) && (
          <CheckField
            variant="switch"
            label={t('trackTurnoversLabel')}
            hint={t('trackTurnoversHint')}
            checked={cfg.trackTurnovers}
            onChange={(v) => set('trackTurnovers', v)}
          />
        )}
        {/* Nested under Turnovers, and only where there is a roster to ask against:
            without one the tap has nobody to attribute the disc to. */}
        {showRoster && cfg.trackTurnovers && (
          <div className="pl-6">
            <CheckField
              variant="switch"
              label={t('trackTurnoverPlayersLabel')}
              hint={t('trackTurnoverPlayersHint')}
              checked={cfg.trackTurnoverPlayers}
              onChange={(v) => set('trackTurnoverPlayers', v)}
            />
          </div>
        )}
        {/* Also nested under Turnovers, but for a different reason than the switch
            above: not because there is nobody to ask — passes never ask — but
            because a pass is credited to whoever holds the disc, and possession only
            changes hands when the Turn button exists (see passesTracked). It needs
            no roster, so it is offered from team detail up, unlike its neighbour. */}
        {statsTrackingEnabled(cfg) && cfg.trackTurnovers && (
          <div className="pl-6">
            <CheckField
              variant="switch"
              label={t('trackPassesLabel')}
              hint={t('trackPassesHint')}
              checked={cfg.trackPasses}
              onChange={(v) => set('trackPasses', v)}
            />
          </div>
        )}
        {showRoster && (
          <CheckField
            variant="switch"
            label={t('trackGoalPlayersLabel')}
            hint={t('trackGoalPlayersHint')}
            checked={cfg.trackGoalPlayers}
            onChange={(v) => set('trackGoalPlayers', v)}
          />
        )}
        {/* Line tracking sits here rather than in a section of its own: it is another
            thing this game tracks, and it is narrower than showRoster on purpose —
            it follows a single roster, so "Both teams" never offers it (see
            lineTrackingEnabled). It names no team; changing the followed team above
            moves it. */}
        {showLines && (
          <>
            <CheckField
              variant="switch"
              label={t('linesEnabledLabel')}
              hint={t('linesEnabledHint')}
              checked={cfg.lines.enabled}
              onChange={(v) => setLines({ enabled: v })}
            />

            {cfg.lines.enabled && (
              <>
                <div>
                  <label className={fieldLabel}>{t('lineSizeLabel')}</label>
                  <NumberField
                    drafts={drafts}
                    name="lineSize"
                    label={t('lineSizeLabel')}
                    value={cfg.lineSize}
                    min={1}
                    max={15}
                    onCommit={(n) => set('lineSize', n)}
                  />
                </div>

                <div>
                  <label className={fieldLabel}>{t('lineGenderCheckLabel')}</label>
                  <select
                    className={inputClass}
                    value={cfg.lines.genderCheck}
                    onChange={(e) => setLines({ genderCheck: e.target.value as LineGenderCheck })}
                  >
                    <option value="none">{t('lineGenderCheckNone')}</option>
                    {/* Without ABBA no ratio is computed and the other divisions have none,
                    so there would be nothing for a line to be checked against. */}
                    {ratioGenderCheckAvailable(cfg.division, cfg.mixedRule) && (
                      <option value="gameRatio">{t('lineGenderCheckRatio')}</option>
                    )}
                    <option value="fixed">{t('lineGenderCheckFixed')}</option>
                  </select>
                  <p className={hintText}>{t(genderCheckHintKey, genderCheckVars)}</p>
                </div>

                {cfg.lines.genderCheck === 'fixed' && (
                  <div>
                    <label className={fieldLabel}>{t('lineFixedFemaleLabel')}</label>
                    <NumberField
                      drafts={drafts}
                      name="lines.fixedFemale"
                      label={t('lineFixedFemaleLabel')}
                      value={cfg.lines.fixedFemale}
                      min={0}
                      max={cfg.lineSize}
                      onCommit={(n) => setLines({ fixedFemale: n })}
                    />
                    <p className={hintText}>
                      {t('lineFixedSplit', {
                        female: cfg.lines.fixedFemale,
                        male: cfg.lineSize - cfg.lines.fixedFemale,
                      })}
                    </p>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </Section>

      {/* Start, always within reach: the matchup and the headline rules, and while
          something blocks the start, what it is — a tap takes you there. */}
      <div className="sticky bottom-0 z-20 -mx-4 border-t border-line bg-pitch/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate font-board text-sm font-bold uppercase">
              {teamOptions[0].label} <span className="text-chalk/40">vs</span>{' '}
              {teamOptions[1].label}
            </p>
            {startProblem ? (
              <button
                type="button"
                className="flex max-w-full items-center gap-1 text-left text-xs text-signal"
                onClick={startProblem.go}
              >
                <span className="truncate">{startProblem.text}</span>
                <span className="shrink-0">
                  <ChevronRightIcon size="w-3 h-3" />
                </span>
              </button>
            ) : (
              <p className="truncate text-xs text-chalk/60">{startSummary}</p>
            )}
          </div>
          <button
            className="shrink-0 rounded-lg bg-accent px-5 py-3 font-board text-base font-bold text-panel active:scale-[0.99] disabled:opacity-40 disabled:active:scale-100"
            disabled={!canStart}
            onClick={() =>
              dispatch({
                type: 'START_GAME',
                config: cfg,
                startingAtMs: cfg.startingTime.enabled
                  ? (todayAt(cfg.startingTime.time, Date.now()) ?? undefined)
                  : undefined,
                timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
              })
            }
          >
            {t('startGame')}
          </button>
        </div>
      </div>

      {showSaveTemplate && (
        <SaveTemplateDialog
          savedNames={savedTemplates.map((template) => template.name)}
          currentName={selectedCustomName}
          onClose={() => setShowSaveTemplate(false)}
          onSave={(name) => {
            saveTemplate({ name, settings: extractTemplateSettings(cfg) });
            setSavedTemplates(loadSavedTemplates());
            setSelectedTemplateKey(`custom:${name}`);
            setShowSaveTemplate(false);
          }}
        />
      )}
      {pendingDeleteTemplate && (
        <ConfirmDeleteTemplateDialog
          name={pendingDeleteTemplate}
          onCancel={() => setPendingDeleteTemplate(null)}
          onConfirm={() => {
            deleteTemplate(pendingDeleteTemplate);
            setSavedTemplates((prev) => prev.filter((t) => t.name !== pendingDeleteTemplate));
            if (selectedTemplateKey === `custom:${pendingDeleteTemplate}`)
              applyTemplateChoice('predefined:grass');
            setPendingDeleteTemplate(null);
          }}
        />
      )}
      {rosterTeam && cfg.teams[rosterTeam].name.trim() !== '' && (
        <TeamRosterDialog
          // Keyed by team, so a half-typed player never carries over to the other roster.
          key={rosterTeam}
          team={teamOptions.find((o) => o.value === rosterTeam)!.label}
          players={cfg.players[rosterTeam]}
          onAdd={(number, name) => addPlayer(rosterTeam, number, name)}
          onRemove={(id) => removePlayer(rosterTeam, id)}
          onSetGender={(id, gender) => setGender(rosterTeam, id, gender)}
          onImport={() => setImportingTeam(rosterTeam)}
          usedByGame={rosters.includes(rosterTeam)}
          onSaveTeam={
            cfg.teams[rosterTeam].name.trim() !== '' && !isSavedTeamName(cfg.teams[rosterTeam].name)
              ? () => addSavedTeam(rosterTeam, cfg.teams[rosterTeam].name.trim())
              : undefined
          }
          lines={
            // Lines are made of this roster, so they are edited beside it — for the
            // team whose lines this game tracks.
            showLines && cfg.lines.enabled && cfg.trackedTeam === rosterTeam ? (
              <SavedLinesEditor
                players={cfg.players[rosterTeam]}
                lines={cfg.lines.saved}
                onChange={setSavedLines}
              />
            ) : undefined
          }
          onClose={() => setRosterTeam(null)}
        />
      )}
      {importingTeam && (
        <RosterImportDialog
          teamLabel={
            cfg.teams[importingTeam].name.trim() || t(importingTeam === 'A' ? 'teamA' : 'teamB')
          }
          existing={cfg.players[importingTeam]}
          // Through setPlayers, so an import into a saved team updates the saved
          // roster too — same as adding a player by hand.
          onApply={(players) => setPlayers(importingTeam, players)}
          onClose={() => setImportingTeam(null)}
        />
      )}
    </div>
  );
}
