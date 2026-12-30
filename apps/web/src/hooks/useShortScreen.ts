import { useSyncExternalStore } from 'react';

/**
 * A phone held upright that is too short for the whole score board with every row
 * under it: at 800 px and below the digits start to be cut off.
 */
export const SHORT_SCREEN = '(orientation: portrait) and (max-height: 800px)';

function subscribe(notify: () => void): () => void {
  const query = window.matchMedia(SHORT_SCREEN);
  query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
}

/** Whether the screen is one of those, following rotation and resizing. */
export function useShortScreen(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(SHORT_SCREEN).matches);
}
