/// <reference types="node" />
// M3.6 Serialisation and public API (GDD 7.3, edge case: invalid/corrupted save data)
import { describe, expect, it } from 'vitest';
import * as core from '../../src/core';
import {
  createEngine,
  createInitialState,
  deserialize,
  EngineError,
  moveKey,
  OFFICIAL_RULES,
  parseMoveKeyPath,
  positionString,
  serialize,
  statusOf,
  toSaveData,
  undo,
  type GameState,
} from '../../src/core';
import { play, pos, rng, sq } from './helpers';

function playedGame(): GameState {
  let s = createInitialState();
  for (const k of ['b5-c6', 'c8-d7', 'c6-b7', 'a8xc6']) s = play(s, k);
  return s;
}

describe('public API', () => {
  it('exposes exactly the GDD functions on the engine object', () => {
    const e = createEngine();
    for (const fn of [
      'createInitialState',
      'legalMoves',
      'legalMovesFrom',
      'isLegalMove',
      'applyMove',
      'undo',
      'statusOf',
      'serialize',
      'deserialize',
      'moveKey',
    ] as const) {
      expect(typeof e[fn]).toBe('function');
      expect(typeof (core as Record<string, unknown>)[fn]).toBe('function');
    }
    expect(e.rules).toBe(OFFICIAL_RULES);
    expect(Object.isFrozen(e)).toBe(true);
  });

  it('createEngine accepts the official rules and rejects anything else', () => {
    expect(createEngine({ version: '1.0.0' }).rules.version).toBe('1.0.0');
    expect(createEngine(OFFICIAL_RULES).rules).toBe(OFFICIAL_RULES);
    expect(() => createEngine({ longestCaptureRequired: true } as never)).toThrow(EngineError);
    expect(() => createEngine({ drawPlyLimit: 40 } as never)).toThrow(/drawPlyLimit/);
    expect(() => createEngine({ flying: true } as never)).toThrow(/Unknown rule/);
    expect(() => createEngine(null as never)).toThrow(/object/);
  });

  it('engine object plays a full turn the same as the free functions', () => {
    const e = createEngine();
    const s = e.createInitialState();
    const m = e.legalMoves(s)[0];
    expect(e.isLegalMove(s, m)).toBe(true);
    const s2 = e.applyMove(s, m);
    expect(e.undo(s2)).toBe(s);
    expect(e.statusOf(s2).kind).toBe('ongoing');
    expect(e.legalMovesFrom(s, m.path[0]).length).toBeGreaterThan(0);
    expect(e.deserialize(e.serialize(s2))).toMatchObject({ ok: true });
    expect(e.moveKey(m)).toMatch(/^[a-l]\d+-[a-l]\d+$/);
    expect(e.chainOptions(s, [m.path[0]]).next.length).toBeGreaterThan(0);
    expect(e.previewChain(s, []).captured).toEqual([]);
  });

  it('moveKey formats quiet and capture moves; parseMoveKeyPath reverses the path', () => {
    expect(moveKey({ path: [sq('c2'), sq('d3')], captures: [] })).toBe('c2-d3');
    expect(moveKey({ path: [sq('c2'), sq('e4'), sq('c6')], captures: [sq('d3'), sq('d5')] })).toBe('c2xe4xc6');
    expect(parseMoveKeyPath('c2xe4xc6')).toEqual([sq('c2'), sq('e4'), sq('c6')]);
    expect(parseMoveKeyPath('c2')).toBeNull();
    expect(parseMoveKeyPath('a1-b2')).toBeNull(); // unplayable
    expect(parseMoveKeyPath('zz-b2')).toBeNull();
    expect(parseMoveKeyPath(5 as never)).toBeNull();
  });
});

describe('serialize / deserialize', () => {
  it('round-trips a game with history, so undo still works after restore', () => {
    const s = playedGame();
    const r = deserialize(serialize(s));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(positionString(r.state.board)).toBe(positionString(s.board));
    expect(r.state.turn).toBe(s.turn);
    expect(r.state.ply).toBe(4);
    expect(r.state.history.map((h) => moveKey(h.move))).toEqual(s.history.map((h) => moveKey(h.move)));
    expect(serialize(r.state)).toBe(serialize(s));
    let u = r.state;
    for (let i = 0; i < 4; i++) u = undo(u);
    expect(positionString(u.board)).toBe(positionString(createInitialState().board));
  });

  it('round-trips piece ids, kings, custom start positions and counters', () => {
    let s = pos({ ivory: ['Kb1', 'e10'], ebony: ['f11', 'Kl11'], quietPlies: 7 });
    s = play(s, 'e10xg12');
    const r = deserialize(toSaveData(s)); // object form accepted too
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.board).toEqual(s.board);
    expect(r.state.start).toEqual(s.start);
    expect(r.state.quietPlies).toBe(0);
  });

  it('round-trips a finished game and keeps it finished', () => {
    const s = play(pos({ ivory: ['e4'], ebony: ['f5'] }), 'e4xg6');
    const r = deserialize(serialize(s));
    expect(r.ok && statusOf(r.state).kind).toBe('win');
  });

  const good = () => JSON.parse(serialize(playedGame()));
  const bad: [string, unknown][] = [
    ['not JSON', '{oops'],
    ['truncated JSON', serialize(playedGame()).slice(0, 40)],
    ['null', null],
    ['number', 42],
    ['array', []],
    ['huge string', 'x'.repeat(2_000_001)],
    ['wrong format', { ...good(), format: 'chess' }],
    ['wrong version', { ...good(), version: 2 }],
    ['wrong rules', { ...good(), rules: '2.0.0' }],
    ['missing start', { ...good(), start: undefined }],
    ['bad start turn', { ...good(), start: { ...good().start, turn: 'red' } }],
    ['bad start counter', { ...good(), start: { ...good().start, quietPlies: -1 } }],
    ['pieces not array', { ...good(), start: { ...good().start, pieces: 'x' } }],
    ['bad piece entry', { ...good(), start: { ...good().start, pieces: [[1, 'b1']] } }],
    ['bad piece id', { ...good(), start: { ...good().start, pieces: [[0, 'b1', 'i']] } }],
    ['bad piece square type', { ...good(), start: { ...good().start, pieces: [[1, 5, 'i']] } }],
    ['bad piece square', { ...good(), start: { ...good().start, pieces: [[1, 'z9', 'i']] } }],
    ['unplayable square', { ...good(), start: { ...good().start, pieces: [[1, 'a1', 'i']] } }],
    [
      'two pieces one square',
      {
        ...good(),
        start: {
          ...good().start,
          pieces: [
            [1, 'b1', 'i'],
            [2, 'b1', 'e'],
          ],
        },
      },
    ],
    ['bad piece code', { ...good(), start: { ...good().start, pieces: [[1, 'b1', 'x']] } }],
    [
      'duplicate ids',
      {
        ...good(),
        start: {
          ...good().start,
          pieces: [
            [1, 'b1', 'i'],
            [1, 'd1', 'i'],
          ],
        },
      },
    ],
    [
      'too many pieces',
      {
        ...good(),
        start: {
          ...good().start,
          pieces: core.PLAYABLE_SQUARES.slice(0, 31).map((q, i) => [i + 1, core.squareName(q), 'i']),
        },
      },
    ],
    ['moves not array', { ...good(), moves: 'b5-c6' }],
    ['move not string', { ...good(), moves: [7] }],
    ['illegal move', { ...good(), moves: ['b5-b7'] }],
    ['skipped compulsory capture', { ...good(), moves: ['b5-c6', 'c8-d7', 'c6-b7', 'l9-k8'] }],
    ['tampered position', { ...good(), position: '.'.repeat(72) }],
    ['tampered turn', { ...good(), turn: 'ebony' }],
    ['tampered counter', { ...good(), quietPlies: 9 }],
  ];

  it.each(bad)('rejects corrupted data safely: %s', (_name, data) => {
    const r = deserialize(data);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(typeof r.error).toBe('string');
  });

  it('rejects moves played after the game ended', () => {
    const s = play(pos({ ivory: ['e4', 'k2'], ebony: ['f5'] }), 'e4xg6');
    const data = { ...toSaveData(s), moves: ['e4xg6', 'k2-j3'] };
    const r = deserialize(data);
    expect(r).toMatchObject({ ok: false });
    expect(!r.ok && r.error).toMatch(/after the game ended/);
  });

  it('never throws on random byte mutations of a save', () => {
    const text = serialize(playedGame());
    const R = rng(12345);
    for (let i = 0; i < 2000; i++) {
      const chars = text.split('');
      const n = 1 + Math.floor(R() * 4);
      for (let j = 0; j < n; j++)
        chars[Math.floor(R() * chars.length)] = String.fromCharCode(32 + Math.floor(R() * 95));
      const r = deserialize(chars.join(''));
      expect(typeof r.ok).toBe('boolean');
      if (r.ok) expect(core.isLegalMove).toBeDefined();
    }
  });

  it('reports unexpected internal failures as errors instead of throwing', () => {
    const evil = {
      ...good(),
      get moves(): never {
        throw new Error('boom');
      },
    };
    expect(deserialize(evil)).toEqual({ ok: false, error: 'Corrupted save data: boom' });
  });
});

describe('architecture boundary', () => {
  it('src/core has zero React / React Native / Expo imports', async () => {
    const { readdirSync, readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const dir = join(__dirname, '../../src/core');
    for (const f of readdirSync(dir)) {
      const text = readFileSync(join(dir, f), 'utf8');
      const imports = [...text.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]);
      for (const i of imports) expect(i.startsWith('./'), `${f} imports ${i}`).toBe(true);
    }
  });
});
