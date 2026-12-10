// M6: rules-screen diagrams are generated from the engine and must stay consistent with it.
import { describe, expect, it } from 'vitest';
import { buildDiagrams } from '../../src/game/rulesDiagrams';
import { parseSquare } from '../../src/core';

describe('rules diagrams', () => {
  const d = buildDiagrams();
  it('builds every diagram from legal engine positions', () => {
    expect(Object.keys(d)).toHaveLength(11);
    for (const dia of Object.values(d)) {
      expect(dia.board).toHaveLength(144);
      expect(dia.caption.length).toBeGreaterThan(10);
    }
  });
  it('captions carry engine-derived facts', () => {
    expect(d.manMove.caption).toContain('2 moves');
    expect(d.compulsory.caption).toContain('1 legal move');
    expect(d.kingMove.caption).toContain('21 squares');
    expect(d.kingCapture.caption).toContain('5 empty squares');
    expect(d.midChain.caption).toContain('still a man');
    expect(d.blockade.caption).toContain('Ebony wins by blockade');
    expect(d.promotion.board[parseSquare('g12')]?.king).toBe(true);
    expect(d.manCapture.targets?.sort()).toEqual([parseSquare('c2'), parseSquare('g6')].sort());
  });
});
