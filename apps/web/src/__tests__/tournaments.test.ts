import { afterEach, describe, expect, it, vi } from 'vitest';
import { calendarDay, formatDays } from '../state/dateFormat';
import { tournamentStatus } from '../state/tournaments';

const WEEKEND = { startsOn: '2027-04-10', endsOn: '2027-04-11' };

describe('a tournament’s status', () => {
  it.each([
    ['2026-12-31', 'preparation'],
    ['2027-04-09', 'preparation'],
    ['2027-04-10', 'inProgress'],
    ['2027-04-11', 'inProgress'],
    ['2027-04-12', 'finished'],
    ['2028-01-01', 'finished'],
  ])('on %s is %s', (today, status) => {
    expect(tournamentStatus(WEEKEND, today)).toBe(status);
  });

  it('is in progress on the only day of a one-day tournament', () => {
    const day = { startsOn: '2027-04-10', endsOn: '2027-04-10' };
    expect(tournamentStatus(day, '2027-04-10')).toBe('inProgress');
    expect(tournamentStatus(day, '2027-04-11')).toBe('finished');
  });
});

describe('a tournament’s days', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('change at midnight where the organizer is', () => {
    const lateOnThe9th = Date.parse('2027-04-09T23:30:00Z');
    expect(calendarDay(lateOnThe9th, 'UTC')).toBe('2027-04-09');
    expect(calendarDay(lateOnThe9th, 'Europe/Madrid')).toBe('2027-04-10');
    expect(calendarDay(lateOnThe9th, 'America/New_York')).toBe('2027-04-09');
  });

  it.each(['America/Los_Angeles', 'Pacific/Auckland'])('are written as they are in %s', (zone) => {
    vi.stubEnv('TZ', zone);
    expect(formatDays('2027-04-10', '2027-04-11')).toBe('10/04/2027 – 11/04/2027');
    expect(formatDays('2027-04-10', '2027-04-10')).toBe('10/04/2027');
  });
});
