import { useSyncExternalStore } from 'react';

function subscribe(onChange: () => void) {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

const read = () => navigator.onLine;

/**
 * Whether the phone reports a connection. `navigator.onLine` false is reliable (no
 * network at all); true only means a network, not that the internet answers — so
 * whatever relies on it still has to handle a request that fails.
 */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, read, () => true);
}
