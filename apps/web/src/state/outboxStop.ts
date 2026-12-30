/**
 * Why a tournament game's events have stopped going to our server: which reasons are for
 * good, and the words for each. The outbox, match history, the game screen's line and the
 * list of unsent actions all go by this.
 */
import type { EventBatchRefusal } from '@scorekeeper/contracts';

export type OutboxStop =
  | Exclude<EventBatchRefusal, { reason: 'gap' }>
  /** The request itself was turned away, whatever was in it. */
  | { reason: 'rejected'; status: number };

/** Every reason, so that a new one is a type error here. */
const REASONS: Record<OutboxStop['reason'], true> = {
  noSuchGame: true,
  malformed: true,
  newerVersion: true,
  wrongControl: true,
  orderTaken: true,
  rejected: true,
};

export const isOutboxStop = (value: unknown): value is OutboxStop =>
  typeof value === 'object' &&
  value !== null &&
  'reason' in value &&
  Object.prototype.hasOwnProperty.call(REASONS, String(value.reason));

/**
 * Whether what was not sent never will be: another phone has control, or the game has been
 * removed. The rest is asked about again when the app is opened, since a new link (opened
 * on this phone) or a new version of our server can solve it.
 */
export const isFinal = ({ reason }: OutboxStop) =>
  reason === 'wrongControl' || reason === 'noSuchGame';

/** The reason in a few words, and then why and what to do about it (i18n keys). */
export function stopWords(stop: OutboxStop) {
  if (stop.reason === 'wrongControl')
    return { title: 'stopControl', text: 'unsentControl' } as const;
  if (stop.reason === 'noSuchGame') return { title: 'stopRemoved', text: 'unsentRemoved' } as const;
  if (stop.reason === 'rejected' && stop.status === 410)
    return { title: 'stopRevoked', text: 'unsentRevoked' } as const;
  if (stop.reason === 'rejected' && stop.status === 404)
    return { title: 'stopNoLink', text: 'unsentNoLink' } as const;
  return { title: 'stopRefused', text: 'unsentRefused' } as const;
}
