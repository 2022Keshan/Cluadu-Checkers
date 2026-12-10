// M3.2 Men movement and basic captures (GDD 3.1, 3.2)
import { describe, expect, it } from 'vitest';
import { createInitialState, legalMoves, legalMovesFrom, moveKey, statusOf, captureAvailable } from '../../src/core';
import { keys, pos, sq } from './helpers';

describe('men: ordinary moves', () => {
  it('Ivory man moves one square diagonally forward (up)', () => {
    expect(keys(pos({ ivory: ['e4'], ebony: ['a12'] }))).toEqual(['e4-d5', 'e4-f5']);
  });

  it('Ebony man moves one square diagonally forward (down)', () => {
    expect(keys(pos({ ivory: ['b1'], ebony: ['e8'], turn: 'ebony' }))).toEqual(['e8-d7', 'e8-f7']);
  });

  it('never moves backward, sideways or more than one square', () => {
    const moves = keys(pos({ ivory: ['e4'], ebony: ['a12'] }));
    expect(moves.some((k) => /-(d3|f3|c6|g6|e5|e6)$/.test(k))).toBe(false);
  });

  it('edge man has a single move; blocked squares are not legal', () => {
    expect(keys(pos({ ivory: ['a2'], ebony: ['l11'] }))).toEqual(['a2-b3']);
    expect(keys(pos({ ivory: ['e4', 'd5'], ebony: ['l11'] }))).toEqual(['d5-c6', 'd5-e6', 'e4-f5']);
  });

  it('opening position: 11 legal moves, all from row 5', () => {
    const moves = legalMoves(createInitialState());
    expect(moves).toHaveLength(11);
    expect(moves.every((m) => m.path[0] >= sq('a5') && m.path[0] <= sq('l5'))).toBe(true);
  });

  it('exactly one legal move', () => {
    const s = pos({ ivory: ['a2'], ebony: ['l11'] });
    expect(legalMoves(s)).toHaveLength(1);
    expect(statusOf(s).kind).toBe('ongoing');
  });
});

describe('men: captures', () => {
  it('captures forward by jumping an adjacent opponent to the empty square beyond', () => {
    const s = pos({ ivory: ['e4'], ebony: ['f5', 'l11'] });
    const moves = legalMoves(s);
    expect(moves.map(moveKey)).toEqual(['e4xg6']);
    expect(moves[0].captures).toEqual([sq('f5')]);
  });

  it('captures backward too', () => {
    expect(keys(pos({ ivory: ['e4'], ebony: ['d3', 'l11'] }))).toEqual(['e4xc2']);
    expect(keys(pos({ ivory: ['b1'], ebony: ['e6'], turn: 'ebony', quietPlies: 0 }))).toEqual(['e6-d5', 'e6-f5']);
    expect(keys(pos({ ivory: ['f5'], ebony: ['e4', 'a12'], turn: 'ebony' }))).toEqual(['e4xg6']);
  });

  it('cannot capture when the landing square is occupied or off the board', () => {
    expect(keys(pos({ ivory: ['e4', 'g6'], ebony: ['f5', 'l11'] }))).not.toContain('e4xg6');
    expect(keys(pos({ ivory: ['e4'], ebony: ['f5', 'g6', 'l11'] }))).toEqual(['e4-d5']);
    expect(keys(pos({ ivory: ['a2'], ebony: ['b3', 'c4'] }))).toEqual([]);
    expect(keys(pos({ ivory: ['b11'], ebony: ['a12', 'l3'] }))).toEqual(['b11-c12']);
  });

  it('a man cannot capture from a distance or over its own piece', () => {
    expect(keys(pos({ ivory: ['e4'], ebony: ['g6', 'l11'] }))).toEqual(['e4-d5', 'e4-f5']);
    expect(keys(pos({ ivory: ['e4', 'f5'], ebony: ['l11'] }))).toEqual(['e4-d5', 'f5-e6', 'f5-g6']);
  });

  it('compulsory capture: ordinary moves are not allowed when any capture exists', () => {
    const s = pos({ ivory: ['e4', 'b1', 'k2'], ebony: ['f5', 'l11'] });
    expect(keys(s)).toEqual(['e4xg6']);
    expect(captureAvailable(s)).toBe(true);
    expect(statusOf(s)).toMatchObject({ kind: 'ongoing', captureRequired: true });
    expect(legalMovesFrom(s, sq('b1'))).toEqual([]);
  });

  it('several pieces able to capture: player may choose any of them', () => {
    const s = pos({ ivory: ['e4', 'i4'], ebony: ['f5', 'h5', 'a12'] });
    expect(keys(s)).toEqual(['e4xg6', 'i4xg6']);
  });

  it('one piece with two capture directions offers both', () => {
    expect(keys(pos({ ivory: ['e4'], ebony: ['d5', 'f3', 'a12'] }))).toEqual(['e4xc6', 'e4xg2']);
  });

  it('legalMovesFrom returns nothing for opponent pieces or empty squares', () => {
    const s = createInitialState();
    expect(legalMovesFrom(s, sq('a8'))).toEqual([]);
    expect(legalMovesFrom(s, sq('a6'))).toEqual([]);
    expect(legalMovesFrom(s, sq('b5')).map(moveKey).sort()).toEqual(['b5-a6', 'b5-c6']);
  });
});
