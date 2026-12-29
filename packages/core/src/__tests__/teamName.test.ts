import { describe, expect, it } from 'vitest';
import { withTeamNames } from '../teamName';

describe('withTeamNames', () => {
  const teams = {
    A: { name: 'RAVENS', color: '#111111' },
    B: { name: 'FOXES', color: '#eeeeee' },
  };

  it('puts the names of now on the teams of a game, whose colours stay', () => {
    expect(withTeamNames(teams, { A: 'CROWS', B: 'WOLVES' })).toEqual({
      A: { name: 'CROWS', color: '#111111' },
      B: { name: 'WOLVES', color: '#eeeeee' },
    });
  });

  it('leaves the name in the game to a team that has no other', () => {
    expect(withTeamNames(teams, { A: null, B: 'WOLVES' })).toMatchObject({
      A: { name: 'RAVENS' },
      B: { name: 'WOLVES' },
    });
    expect(withTeamNames(teams, { A: null, B: null })).toEqual(teams);
  });
});
