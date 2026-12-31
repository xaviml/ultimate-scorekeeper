import { vi } from 'vitest';

/**
 * Vitest's own `waitFor` gives up after a second, which a busy runner can take. This limit
 * is for what never happens, and two in a row still fit in the time a test has
 * (vitest.config.ts), so that it is the wait that fails and says what was missing.
 */
export const waitFor = <T>(check: () => T | Promise<T>) =>
  vi.waitFor(check, { timeout: 10_000, interval: 5 });
