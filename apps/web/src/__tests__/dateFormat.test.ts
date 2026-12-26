import { describe, expect, it } from 'vitest';
import { formatDateTime, formatDayHeading } from '../state/dateFormat';

const AUG_18 = new Date(2026, 7, 18, 9, 5).getTime();

describe('dates', () => {
  it('writes when a game started as digits, the same in every language', () => {
    expect(formatDateTime(AUG_18)).toBe('18/08/2026 09:05');
  });

  it('heads a day of match history in words, short enough for a phone in every language', () => {
    expect(formatDayHeading(AUG_18, 'en')).toBe('Tuesday, 18 August 2026');
    expect(formatDayHeading(AUG_18, 'es')).toBe('martes, 18 agosto 2026');
    expect(formatDayHeading(AUG_18, 'ca')).toBe('dimarts, 18 agost 2026');
  });
});
