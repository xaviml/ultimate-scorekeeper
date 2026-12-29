import { useT } from '../i18n/useT';
import { StreamIcon } from './icons';

/**
 * The way to a game's video, in a new tab. A camera in a corner and nothing louder, since
 * the score is what the page is for; with `words`, it says so where there is room.
 */
export function WatchLink({
  url,
  label,
  words = false,
  className = '',
}: {
  url: string;
  /** Its name where there are several, which has to say which game it is. */
  label?: string;
  words?: boolean;
  className?: string;
}) {
  const { t } = useT();
  const name = label ?? t('btnWatchStream');
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={name}
      title={name}
      className={`inline-flex h-11 min-w-11 items-center justify-end gap-1.5 rounded-md font-board text-xs font-semibold text-accent active:scale-95 ${className}`}
    >
      <StreamIcon size="w-5 h-5" />
      {words && <span className="hidden sm:inline">{t('btnWatchStream')}</span>}
    </a>
  );
}
