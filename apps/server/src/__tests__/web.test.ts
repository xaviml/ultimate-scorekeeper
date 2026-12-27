import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { web } from '../web';

describe('the app', () => {
  const root = mkdtempSync(join(tmpdir(), 'web-'));
  const server = new Hono();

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
});
