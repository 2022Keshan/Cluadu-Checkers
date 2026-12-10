import { CELLS, PLAYABLE_SQUARES, isPlayable, parseSquare, rowOf } from './board';
import { EngineError, type Board, type Color, type GameState, type Piece, type Position } from './types';

const ROWS_PER_SIDE = 5;
export const MAX_PIECES_PER_SIDE = 30;

function freezeBoard(cells: (Piece | null)[]): Board {
  return Object.freeze(cells);
}

/** The standard opening position: 30 Ivory men on rows 1-5, 30 Ebony men on rows 8-12, Ivory to move. */
export function initialPosition(): Position {
  const cells: (Piece | null)[] = new Array(CELLS).fill(null);
  let ivoryId = 1;
  let ebonyId = 31;
  for (const sq of PLAYABLE_SQUARES) {
    const row = rowOf(sq);
    if (row <= ROWS_PER_SIDE) cells[sq] = Object.freeze({ id: ivoryId++, color: 'ivory', king: false });
    else if (row > 12 - ROWS_PER_SIDE)
      cells[sq] = Object.freeze({ id: ebonyId++, color: 'ebony', king: false });
  }
  return Object.freeze({ board: freezeBoard(cells), turn: 'ivory', quietPlies: 0 });
}

export function stateFromPosition(position: Position): GameState {
  validatePosition(position);
  return Object.freeze({
    board: position.board,
    turn: position.turn,
    quietPlies: position.quietPlies,
    ply: 0,
    start: Object.freeze({ board: position.board, turn: position.turn, quietPlies: position.quietPlies }),
    history: Object.freeze([]),
  });
}

/** A fresh standard game. */
export function createInitialState(): GameState {
  return stateFromPosition(initialPosition());
}

export interface SetupSpec {
  /** Square names; prefix "K" for a king, e.g. ["c3", "Kf6"]. */
  readonly ivory?: readonly string[];
  readonly ebony?: readonly string[];
  readonly turn?: Color;
  readonly quietPlies?: number;
}

/**
 * Build a custom position (for scenarios, rules diagrams and tests).
 * Validates squares, duplicates and piece counts.
 */
export function setupPosition(spec: SetupSpec): Position {
  const cells: (Piece | null)[] = new Array(CELLS).fill(null);
  const nextId = { ivory: 1, ebony: 31 };
  const place = (color: Color, names: readonly string[] = []) => {
    for (const raw of names) {
      const king = raw.startsWith('K');
      const sq = parseSquare(king ? raw.slice(1) : raw);
      if (!isPlayable(sq)) throw new EngineError('BAD_POSITION', `${raw} is not a playable square`);
      if (cells[sq]) throw new EngineError('BAD_POSITION', `Two pieces on ${raw}`);
      cells[sq] = Object.freeze({ id: nextId[color]++, color, king });
    }
  };
  place('ivory', spec.ivory);
  place('ebony', spec.ebony);
  const position: Position = Object.freeze({
    board: freezeBoard(cells),
    turn: spec.turn ?? 'ivory',
    quietPlies: spec.quietPlies ?? 0,
  });
  validatePosition(position);
  return position;
}

/** Throws EngineError('BAD_POSITION') if the position breaks a structural invariant. */
export function validatePosition(position: Position): void {
  const bad = (msg: string): never => {
    throw new EngineError('BAD_POSITION', msg);
  };
  if (!position || typeof position !== 'object') bad('Position missing');
  const { board, turn, quietPlies } = position;
  if (!Array.isArray(board) || board.length !== CELLS) bad('Board must have 144 cells');
  if (turn !== 'ivory' && turn !== 'ebony') bad('Turn must be ivory or ebony');
  if (!Number.isInteger(quietPlies) || quietPlies < 0) bad('quietPlies must be a non-negative integer');
  const ids = new Set<number>();
  const counts = { ivory: 0, ebony: 0 };
  board.forEach((p, sq) => {
    if (p === null) return;
    if (!p || typeof p !== 'object') bad(`Bad cell ${sq}`);
    if (!isPlayable(sq)) bad(`Piece on non-playable square ${sq}`);
    if (p.color !== 'ivory' && p.color !== 'ebony') bad(`Bad colour at ${sq}`);
    if (typeof p.king !== 'boolean') bad(`Bad king flag at ${sq}`);
    if (!Number.isInteger(p.id) || p.id < 1) bad(`Bad piece id at ${sq}`);
    if (ids.has(p.id)) bad(`Duplicate piece id ${p.id}`);
    ids.add(p.id);
    counts[p.color as Color]++;
  });
  if (counts.ivory > MAX_PIECES_PER_SIDE || counts.ebony > MAX_PIECES_PER_SIDE) {
    bad('More than 30 pieces for one side');
  }
}

/** Piece counts per side. */
export function countPieces(board: Board): Record<Color, { men: number; kings: number; total: number }> {
  const out = {
    ivory: { men: 0, kings: 0, total: 0 },
    ebony: { men: 0, kings: 0, total: 0 },
  };
  for (const p of board) {
    if (!p) continue;
    const c = out[p.color];
    if (p.king) c.kings++;
    else c.men++;
    c.total++;
  }
  return out;
}
