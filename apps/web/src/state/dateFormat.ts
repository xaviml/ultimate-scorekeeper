/**
 * Every date the app shows, in the phone's local time.
 *
 * The report's start time and the shared message are plain digits — day first, the
 * year, the 24-hour clock ("22/11/2026 10:00") — the same in every language, because
 * a shared report is read by whoever it is forwarded to, in any language.
 *
 * Match history's day headings are words, in the app's language (`formatDayHeading`).
 */
import type { Lang } from '../i18n/useT';

const pad = (n: number) => String(n).padStart(2, '0');

/** "22/11/2026". */
export function formatDate(atMs: number): string {
  const d = new Date(atMs);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** "10:00", on the 24-hour clock in every language — a tournament schedule is written that way. */
export function formatTime(atMs: number): string {
  const d = new Date(atMs);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "10:00:42", for the start and finish times, which are read next to a duration in seconds. */
export function formatTimeWithSeconds(atMs: number): string {
  return `${formatTime(atMs)}:${pad(new Date(atMs).getSeconds())}`;
}

/** "22/11/2026 10:00". */
export const formatDateTime = (atMs: number) => `${formatDate(atMs)} ${formatTime(atMs)}`;

const LOCALES: Record<Lang, string> = { en: 'en-GB', es: 'es-ES', ca: 'ca-ES' };

/**
 * A day as match history heads it: "Tuesday, 18 August 2026". Spanish and Catalan
 * keep the weekday and month in full but drop the connecting words their own long
 * form puts in ("martes, 18 de agosto de 2026", "dimarts, 18 d’agost del 2026"),
 * which made the heading too long for a phone: "martes, 18 agosto 2026". Built from
 * the standalone names, so Catalan gets "agost" rather than "d’agost".
 */
export function formatDayHeading(atMs: number, lang: Lang): string {
  const locale = LOCALES[lang];
  if (lang === 'en') {
    return new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(atMs);
  }
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, options).format(atMs);
  const d = new Date(atMs);
  return `${part({ weekday: 'long' })}, ${d.getDate()} ${part({ month: 'long' })} ${d.getFullYear()}`;
}
