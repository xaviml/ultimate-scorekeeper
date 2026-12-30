import '@testing-library/jest-dom';
import { configure } from '@testing-library/react';

// How long `findBy…` and `waitFor` go on looking: 1 s by default, which a page that
// waits for a few answers can take on a busy runner. It returns as soon as it finds.
configure({ asyncUtilTimeout: 10_000 });

// jsdom has no layout, so scrolling is unimplemented and every call logs a stack
// trace. The guide screen scrolls itself to the top on mount; stub it out so that
// is silent rather than noise on every test run.
window.scrollTo = () => {};

// jsdom has no matchMedia at all. usePwaInstall (behind InstallBanner, mounted by
// App) calls it on every render to detect standalone display mode; without a stub
// any test that renders App throws instead of just seeing "not installed".
window.matchMedia ??= () =>
  ({
    matches: false,
    media: '',
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }) as unknown as MediaQueryList;

// Every page is an address now (hooks/useRoute), and jsdom keeps one window — and so
// one URL and history — for a whole test file. Each test starts on a fresh entry with
// no address, the way a new tab opens the app.
import { beforeEach } from 'vitest';
beforeEach(() => {
  history.replaceState(null, '', '/');
});
