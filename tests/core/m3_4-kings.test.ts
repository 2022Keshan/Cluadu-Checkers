// M3.4 Flying kings (GDD 3.4)
import { describe, expect, it } from 'vitest';
import { legalMoves, moveKey } from '../../src/core';
import { keys, pieceAt, play, pos, sq } from './helpers';

describe('flying kings: movement', () => {
  it('moves any number of empty squares along all four diagonals', () => {
    const s = pos({ ivory: ['Kf7'], ebony: ['a10'] });
    const k = keys(s);
    expect(k).toHaveLength(21);
    for (const t of ['a12', 'k12', 'a2', 'l1', 'e6', 'g8']) expect(k).toContain(`f7-${t}`);
  });

  it('cannot pass through or land on friendly pieces', () => {
    const k = keys(pos({ ivory: ['Kf7', 'h9'], ebony: ['a10'] }));
    expect(k).toContain('f7-g8');
    expect(k).not.toContain('f7-h9');
    expect(k).not.toContain('f7-i10');
  });

  it('cannot pass through an opponent piece without capturing', () => {
    const s = pos({ ivory: ['Kf7'], ebony: ['h9', 'i10', 'a10'] });
    // Two opponents in a row: no capture along that line, and no quiet move through them.
    const k = keys(s);
    expect(k.every((m) => !m.includes('x'))).toBe(true);
    expect(k).not.toContain('f7-j11');
    expect(k).toContain('f7-g8');
  });

  it('Ebony king moves both ways too', () => {
    expect(keys(pos({ ivory: ['l1'], ebony: ['Ka12'], turn: 'ebony' }))).toEqual(
      ['b11', 'c10', 'd9', 'e8', 'f7', 'g6', 'h5', 'i4', 'j3', 'k2'].map((t) => `a12-${t}`).sort(),
    );
  });
});

describe('flying kings: captures', () => {
  it('captures from a distance with a choice of landing squares', () => {
    const s = pos({ ivory: ['Kb3'], ebony: ['f7', 'a10'] });
    expect(keys(s)).toEqual(['b3xg8', 'b3xh9', 'b3xi10', 'b3xj11', 'b3xk12']);
    for (const m of legalMoves(s)) expect(m.captures).toEqual([sq('f7')]);
  });

  it('landing squares stop at the next occupied square', () => {
    expect(keys(pos({ ivory: ['Kb3', 'j11'], ebony: ['f7', 'a10'] }))).toEqual(['b3xg8', 'b3xh9', 'b3xi10']);
    expect(keys(pos({ ivory: ['Kb3'], ebony: ['f7', 'g8', 'a10'] }))).not.toContain('b3xg8');
  });

  it('cannot jump over a friendly piece', () => {
    expect(keys(pos({ ivory: ['Kb3', 'd5'], ebony: ['f7', 'a10'] })).some((m) => m.includes('x'))).toBe(false);
  });

  it('chain with direction change; landing choice decides whether it continues', () => {
    // a2 x b3 lands c4/d5/e6/f7/... ; from e6 the king can take d7 (up-left), from the
    // other landings there is no further capture, so those end the turn.
    const s = pos({ ivory: ['Ka2'], ebony: ['b3', 'd7', 'l1'] });
    const k = keys(s);
    expect(k).toContain('a2xd5');
    expect(k).toContain('a2xe6xc8');
    expect(k).toContain('a2xe6xa10');
    expect(k).not.toContain('a2xe6'); // e6 has a further capture, so the chain must continue
    expect(k).toContain('a2xf7');
  });

  it('captures backward and in any direction', () => {
    expect(keys(pos({ ivory: ['Kh9'], ebony: ['e6', 'l11'] }))).toEqual(['h9xa2', 'h9xb3', 'h9xc4', 'h9xd5']);
  });

  it('captured pieces keep blocking: a later jump cannot land on or beyond a captured piece', () => {
    // f1 x e2 -> c4, x e6 -> f7, x g6 -> h5, x g4 -> f3 ... e2 (captured, still on board)
    // blocks the line, so e2/d1 are never landing squares after g4.
    const s = pos({ ivory: ['Kf1'], ebony: ['e2', 'e6', 'g6', 'g4'] });
    const k = keys(s);
    expect(k).toContain('f1xc4xf7xh5xf3');
    for (const m of legalMoves(s)) {
      const i = m.captures.indexOf(sq('g4'));
      if (i >= 0 && m.captures.indexOf(sq('e2')) >= 0 && m.captures.indexOf(sq('e2')) < i) {
        expect([sq('e2'), sq('d1')]).not.toContain(m.path[i + 1]);
      }
    }
  });

  it('captured pieces block the line: the king cannot fly back over a piece it has taken', () => {
    const s = pos({ ivory: ['Ka2'], ebony: ['c4', 'l1'] });
    expect(keys(s)).toEqual(['a2xd5', 'a2xe6', 'a2xf7', 'a2xg8', 'a2xh9', 'a2xi10', 'a2xj11', 'a2xk12']);
  });

  it('a king does not promote again', () => {
    const after = play(pos({ ivory: ['Kf7'], ebony: ['a10'] }), 'f7-k12');
    expect(pieceAt(after, 'k12')).toMatchObject({ king: true });
    expect(after.history[0].promoted).toBe(false);
  });

  it('king capture chain moves are uniquely identified by their key', () => {
    const s = pos({ ivory: ['Kf1'], ebony: ['e2', 'e6', 'g6', 'g4'] });
    const all = legalMoves(s).map(moveKey);
    expect(new Set(all).size).toBe(all.length);
  });
});
