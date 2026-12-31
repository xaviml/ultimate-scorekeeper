import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // As in the app (apps/web/vite.config.ts), a limit is for a test that hangs, not for
    // a slow one. See `waitFor` in src/__tests__/waitFor.ts too.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
