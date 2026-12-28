/**
 * Sharing a report as a link: Share (the phone's share sheet) and Copy link send the
 * same text — the result, the field and when it started, and the link
 * (`shareMessage`).
 *
 * One link per game. The first share uploads the game and remembers the link with
 * its edit token (state/sharedLinks.ts); every later share sends that same link, and
 * uploads first only when the game has changed since — a goal undone and replayed, a
 * name fixed. A game received from someone else is never uploaded from here: it
 * carries its link but no token.
 *
 * The share sheet only opens while the tap's user activation is alive, so `share`
 * and `copy` are deliberately not async: with nothing to upload they reach
 * `navigator.share` / the clipboard synchronously inside the click (the payload is
 * encoded ahead of time, whenever the game changes, so "has it changed?" needs no
 * waiting either). With an upload first, Chrome on Android still lets the sheet open
 * a moment later; Safari may not — then the link is ready and the button asks for a
 * second tap ("tapAgain"), which goes the synchronous way.
 *
 * Offered only where it can work (`available`): a share server configured and
 * answering, and a game that has ended — finished, or left from the menu — the same
 * test match history files a game by. Never during play.
 *
 * A link this phone created is also **kept up to date without a tap**: whenever the
 * report is showing an ended game that differs from what was last uploaded — the
 * volunteer went back to the game, fixed the score, and came back — it is uploaded
 * to the same link straight away, so everyone holding the link sees the correction
 * on their next refresh. Quietly: a failure is retried when the connection returns
 * or the report is next opened. It only ever updates; a link gone from the server
 * is replaced on the next explicit share, never behind the volunteer's back.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useT } from '../i18n/useT';
import { copyText } from '../state/clipboard';
import { shouldArchiveGame } from '../state/gameHistory';
import { shareMessage } from '../state/reportCard';
import {
  createSharedGame,
  shareConfigured,
  sharedGameUrl,
  ShareError,
  updateSharedGame,
} from '../state/shareApi';
import { loadSharedLink, saveSharedLink, type SharedLink } from '../state/sharedLinks';
import { encodeGamePayload, payloadFingerprint } from '../state/sharePayload';
import type { GameState } from '@scorekeeper/core';
import { useShareServer } from './useShareServer';

export type ShareAction = 'share' | 'copy';
export type ShareStatus =
  | { kind: 'idle' }
  | { kind: 'working'; action: ShareAction }
  | { kind: 'copied' }
  | { kind: 'failed'; action: ShareAction }
  | { kind: 'tapAgain'; action: ShareAction };

const FEEDBACK_MS = 2500;

interface Encoded {
  payload: string;
  fingerprint: string;
}

async function encode(state: GameState): Promise<Encoded> {
  const payload = await encodeGamePayload(state);
  return { payload, fingerprint: payloadFingerprint(payload) };
}

/**
 * @param receivedLinkId the link a game was opened from (the shared page), which is
 *   the link to send on — a recipient never creates one of their own.
 * @param offered false for a game that is not this phone's to share.
 */
export function useShareGame(state: GameState, receivedLinkId?: string, offered = true) {
  const { t } = useT();
  const [status, setStatus] = useState<ShareStatus>({ kind: 'idle' });
  const encoded = useRef<Encoded | null>(null);
  /** The upload under way, so a tap during the automatic update waits for it instead of sending a second. */
  const inflight = useRef<Promise<string> | null>(null);
  /** Set below; the encoding effect calls it once a fresh payload is ready. */
  const autoSync = useRef<() => void>(() => {});
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // A configured server, an ended game, and the server actually answering — not just
  // the browser saying it is online (see useShareServer).
  const { reachable: available, recheck } = useShareServer(
    offered && shareConfigured() && shouldArchiveGame(state),
  );
  const canShareSheet = typeof navigator.share === 'function';

  useEffect(() => {
    let alive = true;
    encoded.current = null;
    if (!offered || !shouldArchiveGame(state)) return;
    void encode(state)
      .then((e) => {
        if (!alive) return;
        encoded.current = e;
        autoSync.current();
      })
      .catch(() => {
        /* Encoded again when a button is pressed. */
      });
    return () => {
      alive = false;
    };
  }, [state, offered]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const flash = useCallback((next: ShareStatus) => {
    setStatus(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setStatus({ kind: 'idle' }), FEEDBACK_MS);
  }, []);

  const currentLink = useCallback(
    (): SharedLink | null =>
      receivedLinkId ? { linkId: receivedLinkId } : loadSharedLink(state.id),
    [receivedLinkId, state.id],
  );

  /** The link, when it can be sent without a round trip: one exists and nothing new needs uploading. */
  const readyLinkId = useCallback((): string | null => {
    const link = currentLink();
    if (!link) return null;
    if (!link.token) return link.linkId;
    return encoded.current?.fingerprint === link.fingerprint ? link.linkId : null;
  }, [currentLink]);

  /**
   * Brings the link up to date with the game, creating it when there is none (or the
   * server no longer has it) unless `updateOnly`; resolves to its id.
   */
  const uploadOnce = useCallback(
    async (updateOnly: boolean): Promise<string> => {
      const link = currentLink();
      if (link && !link.token) return link.linkId;
      const now = encoded.current ?? (await encode(state));
      if (link?.token) {
        if (link.fingerprint === now.fingerprint) return link.linkId;
        try {
          await updateSharedGame(link.linkId, link.token, now.payload);
          saveSharedLink(state.id, { ...link, fingerprint: now.fingerprint });
          return link.linkId;
        } catch (err) {
          // Gone from the server (expired two years after its last update) or no longer
          // this phone's to change: the game gets a new link rather than none.
          if (!(err instanceof ShareError && (err.status === 404 || err.status === 403))) throw err;
          if (updateOnly) throw err;
        }
      }
      if (updateOnly) throw new Error('no link to update');
      const created = await createSharedGame(now.payload);
      saveSharedLink(state.id, {
        linkId: created.id,
        token: created.token,
        fingerprint: now.fingerprint,
      });
      return created.id;
    },
    [currentLink, state],
  );

  /** One upload at a time: each waits for the one before, then checks again. */
  const upload = useCallback(
    (updateOnly = false): Promise<string> => {
      const next = (inflight.current ?? Promise.resolve(''))
        .catch(() => '')
        .then(() => uploadOnce(updateOnly));
      inflight.current = next;
      const clear = () => {
        if (inflight.current === next) inflight.current = null;
      };
      next.then(clear, clear);
      return next;
    },
    [uploadOnce],
  );

  // The automatic update: only for a link this phone created, only while sharing is
  // available (ended game, online, configured), and only when the game has changed.
  autoSync.current = () => {
    if (receivedLinkId || !available) return;
    const link = loadSharedLink(state.id);
    const now = encoded.current;
    if (!link?.token || !now || link.fingerprint === now.fingerprint) return;
    upload(true).catch(() => {
      /* Retried when the connection returns or the report is next opened. */
    });
  };
  // Coming back online is the retry.
  useEffect(() => {
    if (available) autoSync.current();
  }, [available]);

  /**
   * Hands the message over. Must reach `navigator.share` / the clipboard before any
   * await. `afterWait` says the tap's activation may be spent, so a refusal means
   * "tap again", not "it failed".
   */
  const deliver = useCallback(
    (action: ShareAction, linkId: string, afterWait: boolean) => {
      const text = shareMessage(state, t, sharedGameUrl(linkId));
      if (action === 'share') {
        navigator.share({ text }).then(
          () => setStatus({ kind: 'idle' }),
          (err: unknown) => {
            const name = (err as DOMException | undefined)?.name;
            // Dismissing the sheet is a decision, not a failure.
            if (name === 'AbortError') setStatus({ kind: 'idle' });
            else if (afterWait && name === 'NotAllowedError')
              setStatus({ kind: 'tapAgain', action });
            else flash({ kind: 'failed', action });
          },
        );
        return;
      }
      void copyText(text).then((ok) => {
        if (ok) flash({ kind: 'copied' });
        else if (afterWait) setStatus({ kind: 'tapAgain', action });
        else flash({ kind: 'failed', action });
      });
    },
    [flash, state, t],
  );

  // Not async, and must stay that way — see the note at the top of the file.
  const run = useCallback(
    (action: ShareAction) => {
      if (status.kind === 'working') return;
      const ready = readyLinkId();
      if (ready) {
        setStatus({ kind: 'idle' });
        deliver(action, ready, false);
        return;
      }
      setStatus({ kind: 'working', action });
      upload().then(
        (linkId) => deliver(action, linkId, true),
        () => {
          flash({ kind: 'failed', action });
          // Perhaps the connection is gone: if so the button goes with it.
          recheck();
        },
      );
    },
    [deliver, flash, readyLinkId, recheck, status.kind, upload],
  );

  const share = useCallback(() => run('share'), [run]);
  const copy = useCallback(() => run('copy'), [run]);

  return { available, canShareSheet, status, share, copy };
}
