import type { DivisionLink } from '@scorekeeper/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAnswer } from '../hooks/useAnswer';
import { back } from '../hooks/useRoute';
import { useT } from '../i18n/useT';
import { copyText } from '../state/clipboard';
import { routePath, type Route } from '../state/route';
import { refusalKey } from '../state/tournaments';
import { fetchLinks, fetchTournament, newLink, revokeLink } from '../state/tournamentsApi';
import { CopyIcon, LinkIcon, PlayersIcon, QrIcon } from './icons';
import { ListGrid } from './ListGrid';
import { Modal } from './Modal';
import { PageHeader } from './PageHeader';
import { QrCode } from './QrCode';
import { SectionCard } from './SectionCard';
import { ConfirmRemoveDialog, Refusal } from './tournamentParts';
import {
  bodyText,
  errorText,
  hintText,
  listGridItem,
  mainColumn,
  narrowBody,
  pageBody,
  pageClass,
  pageColumns,
  primaryButton,
  secondaryButton,
  sideColumn,
} from './ui';

/** The address of one of the app's pages, to be given to someone else. */
const addressOf = (route: Route) => new URL(routePath(route), location.origin).href;

/** Replacing or revoking a link that works, which asks first. */
type Change = { kind: 'renew' | 'revoke'; division: DivisionLink['division'] };

/**
 * A tournament's links (/organize/<id>/share): the public one, which never changes, and
 * one for each division's scorekeepers, which can be revoked and made again.
 */
export function TournamentShare({
  tournamentId,
  onExpired,
}: {
  tournamentId: string;
  onExpired: () => void;
}) {
  const { t } = useT();
  const loadTournament = useCallback(() => fetchTournament(tournamentId), [tournamentId]);
  const loadLinks = useCallback(() => fetchLinks(tournamentId), [tournamentId]);
  const tournament = useAnswer(loadTournament, onExpired);
  const links = useAnswer(loadLinks, onExpired);
  const [change, setChange] = useState<Change | null>(null);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<number | null>(null);

  const { setAnswer } = links;
  /** Asks again, leaving what there is on screen until the answer comes. */
  const reload = async () => {
    const next = await loadLinks();
    setAnswer(next);
    if (!next.ok && next.status === 401) onExpired();
  };

  const create = async (divisionId: string) => {
    setBusy(true);
    setRefused(null);
    const answer = await newLink(tournamentId, divisionId);
    // A division removed meanwhile leaves the list with the reload.
    if (!answer.ok && answer.status !== 404) setRefused(answer.status);
    if (!answer.ok && answer.status === 401) onExpired();
    else await reload();
    setBusy(false);
  };

  const failed = [tournament.answer, links.answer].find((answer) => answer && !answer.ok);
  const retry = () => {
    tournament.retry();
    links.retry();
  };

  return (
    <div className={`${pageClass} pb-10`}>
      <PageHeader
        title={t('shareTitle')}
        backLabel={t('btnBack')}
        onBack={() => back({ name: 'tournament', id: tournamentId })}
      />
      {tournament.answer?.ok && links.answer?.ok ? (
        <div className={pageBody}>
          <div className={pageColumns}>
            <SectionCard
              className={sideColumn}
              title={t('sharePublic')}
              icon={<LinkIcon size="w-4 h-4" />}
            >
              <p className={bodyText}>{t('sharePublicHint')}</p>
              <SharedLink
                name={t('sharePublic')}
                url={addressOf({ name: 'publicTournament', slug: tournament.answer.data.slug })}
              />
            </SectionCard>
            <SectionCard
              className={mainColumn}
              title={t('shareScorekeepers')}
              icon={<PlayersIcon size="w-4 h-4" />}
            >
              {links.answer.data.length === 0 ? (
                <p className={bodyText}>{t('shareNoDivisions')}</p>
              ) : (
                <p className={bodyText}>{t('shareScorekeepersHint')}</p>
              )}
              {refused !== null && (
                <p role="alert" className={errorText}>
                  {t(refusalKey(refused))}
                </p>
              )}
              <ListGrid beside>
                {links.answer.data.map(({ division, link }) => (
                  <li
                    key={division.id}
                    data-division-link={division.name}
                    className={`space-y-2 py-3 ${listGridItem}`}
                  >
                    <h3 className="break-words font-board font-semibold">{division.name}</h3>
                    {link === null ? (
                      <button
                        type="button"
                        className={`${primaryButton} w-full`}
                        disabled={busy}
                        onClick={() => void create(division.id)}
                      >
                        {t('shareCreate')}
                      </button>
                    ) : (
                      <>
                        {link.token === null ? (
                          <p className={hintText}>{t('shareHidden')}</p>
                        ) : (
                          <SharedLink
                            name={division.name}
                            url={addressOf({ name: 'scorekeeper', token: link.token })}
                          />
                        )}
                        <div className="flex justify-between gap-3">
                          {(['renew', 'revoke'] as const).map((kind) => (
                            <button
                              key={kind}
                              type="button"
                              className="min-h-11 font-board text-sm text-chalk/70 underline underline-offset-4"
                              onClick={() => setChange({ kind, division })}
                            >
                              {t(kind === 'renew' ? 'shareRenew' : 'shareRevoke')}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </li>
                ))}
              </ListGrid>
            </SectionCard>
          </div>
        </div>
      ) : (
        <div className={narrowBody}>
          <SectionCard>
            {failed && !failed.ok ? (
              <Refusal status={failed.status} onRetry={retry} />
            ) : (
              <p className={bodyText}>{t('shareLoading')}</p>
            )}
          </SectionCard>
        </div>
      )}

      {change && (
        <ConfirmRemoveDialog
          title={t(change.kind === 'renew' ? 'shareRenewTitle' : 'shareRevokeTitle')}
          question={t(change.kind === 'renew' ? 'shareRenewConfirm' : 'shareRevokeConfirm', {
            name: change.division.name,
          })}
          confirmLabel={t(change.kind === 'renew' ? 'shareRenew' : 'shareRevoke')}
          remove={() =>
            (change.kind === 'renew' ? newLink : revokeLink)(tournamentId, change.division.id)
          }
          onRemoved={() => {
            setChange(null);
            setRefused(null);
            void reload();
          }}
          onExpired={onExpired}
          onClose={() => setChange(null)}
        />
      )}
    </div>
  );
}

/** A link written out, to be copied or shown as a QR code for another phone to read. */
function SharedLink({ name, url }: { name: string; url: string }) {
  const { t } = useT();
  const [copied, setCopied] = useState<boolean | null>(null);
  const [showQr, setShowQr] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  // A new link has not been copied.
  useEffect(() => setCopied(null), [url]);

  const copy = async () => {
    setCopied(await copyText(url));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(null), 2000);
  };

  return (
    <>
      <p data-link className="break-all text-sm select-all">
        {url}
      </p>
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          className={`${secondaryButton} flex items-center justify-center gap-2`}
          onClick={() => void copy()}
        >
          <CopyIcon size="w-4 h-4" />
          <span aria-live="polite">
            {t(copied === null ? 'copyReport' : copied ? 'copied' : 'copyFailed')}
          </span>
        </button>
        <button
          type="button"
          className={`${secondaryButton} flex items-center justify-center gap-2`}
          onClick={() => setShowQr(true)}
        >
          <QrIcon size="w-4 h-4" />
          {t('shareQr')}
        </button>
      </div>
      {showQr && (
        <Modal title={name} onClose={() => setShowQr(false)} size="sm" showClose>
          <QrCode text={url} label={`${t('shareQr')}: ${name}`} />
          <p className="break-all text-center text-xs text-chalk/60">{url}</p>
        </Modal>
      )}
    </>
  );
}
