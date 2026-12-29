import { describe, expect, it } from 'vitest';
import { gameDetailsSchema } from '../gameDetails';
import { STREAM_URL_MAX } from '../streamUrl';

const read = (streamUrl: unknown) => gameDetailsSchema.safeParse({ streamUrl });

describe('a game’s streaming link', () => {
  it('is an http or https address, or none', () => {
    for (const url of [
      'https://youtu.be/abc',
      'http://localhost:8080/live',
      'HTTPS://www.twitch.tv/cup?t=1#now',
    ])
      expect(read(url).data, url).toEqual({ streamUrl: url });
    expect(read('  https://youtu.be/abc\n').data).toEqual({ streamUrl: 'https://youtu.be/abc' });
    expect(read(null).data).toEqual({ streamUrl: null });
  });

  it('is nothing else', () => {
    for (const url of [
      '',
      'youtu.be/abc',
      'javascript:alert(1)',
      ' JavaScript://%0aalert(1)',
      'data:text/html,hello',
      'ftp://example.com/video',
      '//example.com',
      'https:example.com',
      'https://',
      'https:///path',
      'https://two words.com',
      'https://youtu.be/a b',
      `https://youtu.be/${'a'.repeat(STREAM_URL_MAX)}`,
      7,
      undefined,
    ])
      expect(read(url).success, String(url)).toBe(false);
  });
});
