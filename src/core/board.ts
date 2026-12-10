import { EngineError, type Color, type Square } from './types';

/** Board geometry: 12 x 12, columns a..l (1..12) left to right, rows 1..12 bottom to top. */
export const SIZE = 12;
export const CELLS = SIZE * SIZE;
export const COLUMNS = 'abcdefghijkl';

/** Column 1..12 of a square. */
export const colOf = (sq: Square): number => (sq % SIZE) + 1;
/** Row 1..12 of a square. */
export const rowOf = (sq: Square): number => Math.floor(sq / SIZE) + 1;
/** Square index from column and row (both 1..12). */
export const squareAt = (col: number, row: number): Square => (row - 1) * SIZE + (col - 1);

export const onBoard = (col: number, row: number): boolean =>
  col >= 1 && col <= SIZE && row >= 1 && row <= SIZE;

/** Official parity rule: with a = 1 .. l = 12, a square is playable when column + row is odd. */
export const isPlayableCR = (col: number, row: number): boolean =>
  onBoard(col, row) && (col + row) % 2 === 1;

export const isPlayable = (sq: Square): boolean =>
  Number.isInteger(sq) && sq >= 0 && sq < CELLS && isPlayableCR(colOf(sq), rowOf(sq));

/** "f7" for column f, row 7. */
export function squareName(sq: Square): string {
  if (!Number.isInteger(sq) || sq < 0 || sq >= CELLS) {
    throw new EngineError('BAD_SQUARE', `Square index out of range: ${sq}`);
  }
  return `${COLUMNS[colOf(sq) - 1]}${rowOf(sq)}`;
}

const NAME_RE = /^([a-l])(1[0-2]|[1-9])$/;

/** Parse "f7" into a square index. Throws on malformed names. */
export function parseSquare(name: string): Square {
  const m = typeof name === 'string' ? NAME_RE.exec(name) : null;
  if (!m) throw new EngineError('BAD_SQUARE', `Bad square name: ${String(name)}`);
  return squareAt(COLUMNS.indexOf(m[1]) + 1, Number(m[2]));
}

/** All 72 playable squares, bottom row first, left to right. */
export const PLAYABLE_SQUARES: readonly Square[] = Array.from({ length: CELLS }, (_, i) => i).filter(
  isPlayable,
);

/** Diagonal directions as [dCol, dRow]. Index 0,1 are "up" (towards row 12). */
export const DIRECTIONS: readonly (readonly [number, number])[] = [
  [-1, 1],
  [1, 1],
  [-1, -1],
  [1, -1],
];

/** Forward row delta for each side: Ivory moves up the board, Ebony down. */
export const forwardOf = (color: Color): 1 | -1 => (color === 'ivory' ? 1 : -1);

/** The far (promotion) row for each side. */
export const farRowOf = (color: Color): number => (color === 'ivory' ? SIZE : 1);

/**
 * RAYS[sq][d] = squares along direction d from sq (nearest first), excluding sq.
 * Precomputed once for fast move generation.
 */
export const RAYS: readonly (readonly (readonly Square[])[])[] = Array.from({ length: CELLS }, (_, sq) =>
  DIRECTIONS.map(([dc, dr]) => {
    const out: Square[] = [];
    let c = colOf(sq) + dc;
    let r = rowOf(sq) + dr;
    while (onBoard(c, r)) {
      out.push(squareAt(c, r));
      c += dc;
      r += dr;
    }
    return out;
  }),
);

export const opponentOf = (color: Color): Color => (color === 'ivory' ? 'ebony' : 'ivory');
