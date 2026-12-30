/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { appVersion } from './scripts/version.mjs';

export default defineConfig({
  plugins: [react()],
  // Compiled into the hashed bundle rather than fetched at runtime: a stale
  // PWA must report the version it is actually running, not the one the
  // server has. Vitest picks this up from here too.
  define: { __APP_VERSION__: JSON.stringify(appVersion) },
  // Same origin as in production: the API is the local server (apps/server).
  server: { proxy: { '/api': `http://localhost:${process.env.PORT ?? 3000}` } },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/setupTests.ts',
    // CI's runners are a few slow, shared cores, where a test can take ten times as
    // long as here. A limit is for a test that hangs, not for a slow one. See
    // `asyncUtilTimeout` in setupTests.ts too.
    testTimeout: 30_000,
    // Node has a localStorage of its own, which would hide the one from jsdom.
    poolOptions: { forks: { execArgv: ['--no-experimental-webstorage'] } },
  },
});
