/**
 * Every date the app shows. A game's times are in the zone it was played in, which is
 * nearly always the reader's own; `formatInGameZone` says so when it is not.
 *
 * The report's start time and the shared message are plain digits — day first, the
 * year, the 24-hour clock ("22/11/2026 10:00") — the same in every language, because
 * a shared report is read by whoever it is forwarded to, in any language.
 *
 * Match history's day headings are words, in the app's language (`formatDayHeading`).
 *
 * Every format takes an IANA time zone, and without one uses the phone's.
 */
import type { Lang, TFunc } from '../i18n/useT';

const digits = (options: Intl.DateTimeFormatOptions) => (atMs: number, timeZone?: string) =>
  new Intl.DateTimeFormat('en-GB', { ...options, timeZone }).format(atMs);

/** "22/11/2026". */
export const formatDate = digits({ day: '2-digit', month: '2-digit', year: 'numeric' });

/** "10:00", on the 24-hour clock in every language — a tournament schedule is written that way. */
export const formatTime = digits({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** "10:00:42", for the start and finish times, which are read next to a duration in seconds. */
export const formatTimeWithSeconds = digits({
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

/** "22/11/2026 10:00". */
export const formatDateTime = (atMs: number, timeZone?: string) =>
  `${formatDate(atMs, timeZone)} ${formatTime(atMs, timeZone)}`;

/** The calendar day of a moment, "2026-11-22", as our server writes the days of a tournament. */
export const calendarDay = (atMs: number, timeZone?: string) =>
  formatDate(atMs, timeZone).split('/').reverse().join('-');

/** The days of a tournament: "10/04/2027 – 11/04/2027", or just "10/04/2027" if it is one. */
export function formatDays(startsOn: string, endsOn: string): string {
  // A day alone is read as midnight UTC, so it has to be written in UTC too.
  const [first, last] = [startsOn, endsOn].map((day) => formatDate(Date.parse(day), 'UTC'));
  return first === last ? first : `${first} – ${last}`;
}

/**
 * The zone a game's times have to be shown in, or undefined when the reader's own says
 * the same. It is the clocks that are compared and not the names, so Madrid and Paris
 * are the same zone here. Undefined too for a game that did not keep its zone, and for
 * one this browser does not know: a shared game is input anyone could have written.
 */
export function awayZone(atMs: number, gameZone: string | undefined): string | undefined {
  try {
    return formatDateTime(atMs, gameZone) === formatDateTime(atMs) ? undefined : gameZone;
  } catch {
    return undefined;
  }
}

/** The day a game was played on where it was played, `YYYY-MM-DD`. */
export const gameDayKey = (atMs: number, gameZone: string | undefined) =>
  calendarDay(atMs, awayZone(atMs, gameZone));

/** Games played on one calendar day. */
export interface GameDay<G> {
  /** The day where they were played, `YYYY-MM-DD` — not what is displayed. */
  key: string;
  /** The first game of that day and its zone, so the heading can be formatted in the user's language. */
  atMs: number;
  timeZone: string | undefined;
  games: G[];
}

/**
 * Games by the day they were played on, days newest first and each day's games in the
 * order they come. `playedAt` says when and in which zone each one was.
 *
 * The day is the one where the game was played, like the time in its row. Games from
 * distant zones can therefore alternate between two days, so a day is looked up rather
 * than expected to be the last one, and the days are sorted at the end.
 */
export function groupByDay<G>(
  games: readonly G[],
  playedAt: (game: G) => { atMs: number; timeZone: string | undefined },
): GameDay<G>[] {
  const days = new Map<string, GameDay<G>>();
  for (const game of games) {
    const { atMs, timeZone: gameZone } = playedAt(game);
    const timeZone = awayZone(atMs, gameZone);
    const key = gameDayKey(atMs, gameZone);
    const day = days.get(key);
    if (day) day.games.push(game);
    else days.set(key, { key, atMs, timeZone, games: [game] });
  }
  return [...days.values()].sort((a, b) => b.key.localeCompare(a.key));
}

/**
 * A moment of a game on the clock of where it was played. Read from somewhere with
 * another time it names the place: "09:00, Sydney time".
 */
export function formatInGameZone(
  format: (atMs: number, timeZone?: string) => string,
  atMs: number,
  gameZone: string | undefined,
  t: TFunc,
): string {
  const zone = awayZone(atMs, gameZone);
  const time = format(atMs, zone);
  return zone ? t('timeInPlace', { time, place: placeName(zone) }) : time;
}

/**
 * "America/Argentina/Buenos_Aires" → "Buenos Aires". A fixed offset has no place, and its
 * id has the sign the wrong way round ("Etc/GMT+5" is GMT-5), so Intl names that one.
 */
function placeName(zone: string): string {
  if (!zone.startsWith('Etc/')) return zone.split('/').pop()!.replace(/_/g, ' ');
  const name = new Intl.DateTimeFormat('en-GB', { timeZone: zone, timeZoneName: 'short' });
  return name.formatToParts(0).find((p) => p.type === 'timeZoneName')!.value;
}

const LOCALES: Record<Lang, string> = { en: 'en-GB', es: 'es-ES', ca: 'ca-ES' };

/**
 * A day as match history heads it: "Tuesday, 18 August 2026". Spanish and Catalan
 * keep the weekday and month in full but drop the connecting words their own long
 * form puts in ("martes, 18 de agosto de 2026", "dimarts, 18 d’agost del 2026"),
 * which made the heading too long for a phone: "martes, 18 agosto 2026". Built from
 * the standalone names, so Catalan gets "agost" rather than "d’agost".
 */
export function formatDayHeading(atMs: number, lang: Lang, timeZone?: string): string {
  const locale = LOCALES[lang];
  if (lang === 'en') {
    return new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone,
    }).format(atMs);
  }
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone }).format(atMs);
  const [day, , year] = formatDate(atMs, timeZone).split('/').map(Number);
  return `${part({ weekday: 'long' })}, ${day} ${part({ month: 'long' })} ${year}`;
}
