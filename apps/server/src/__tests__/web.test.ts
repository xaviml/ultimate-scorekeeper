import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import type { Database } from '../db/connect';
import type { LiveEvents } from '../liveEvents';
import { web } from '../web';
import { SECURITY_HEADERS } from './securityHeaders';

describe('the app', () => {
  const root = mkdtempSync(join(tmpdir(), 'web-'));
  // As index.ts puts them together. Nothing here reads the database.
  const server = createApp(
    {} as Database,
    {
      methods: { google: false, email: false },
      handler: () => new Response(null, { status: 404 }),
      codeOf: async () => null,
      organizerOf: async () => null,
    },
    async () => false,
    {} as LiveEvents,
    'a secret for tests',
  );

  beforeAll(() => {
    mkdirSync(join(root, 'assets'));
    mkdirSync(join(root, 'guide'));
    writeFileSync(join(root, 'index.html'), '<title>App</title>');
    writeFileSync(join(root, 'sw.js'), '// worker');
    writeFileSync(join(root, 'assets/index-abc123.js'), '// app');
    server.route('/', web(root));
  });

  afterAll(() => rmSync(root, { recursive: true }));

  it('is served at the root, and asked for again on every visit', async () => {
    const response = await server.request('/');

    expect(await response.text()).toBe('<title>App</title>');
    expect(response.headers.get('Cache-Control')).toBe('no-cache');
  });

  it('never leaves an old service worker in a cache', async () => {
    const response = await server.request('/sw.js');

    expect(response.headers.get('Content-Type')).toContain('text/javascript');
    expect(response.headers.get('Cache-Control')).toBe('no-cache');
  });

  it('caches for good the files with a hash in their name', async () => {
    const response = await server.request('/assets/index-abc123.js');

    expect(response.headers.get('Cache-Control')).toContain('immutable');
  });

  // `/guide` is also the folder with the guides' pictures.
  it.each(['/history', '/s/k3J9xQ2aBc', '/s/%', '/guide', '/guide/advanced'])(
    'is served at the address of its page %s',
    async (path) => {
      const response = await server.request(path);

      expect(response.status).toBe(200);
      expect(await response.text()).toBe('<title>App</title>');
      expect(response.headers.get('Cache-Control')).toBe('no-cache');
    },
  );

  it('answers 404 for what does not exist', async () => {
    expect((await server.request('/api/nothing')).status).toBe(404);
    expect((await server.request('/assets/old.js')).status).toBe(404);
    expect((await server.request('/guide/old.png')).status).toBe(404);
  });

  it.each(['/', '/join/a-token', '/sw.js', '/assets/index-abc123.js', '/assets/old.js'])(
    'cannot be framed by another site, nor tell it its address (%s)',
    async (path) => {
      const { headers } = await server.request(path);

      expect(Object.fromEntries(headers)).toMatchObject(SECURITY_HEADERS);
    },
  );
});
