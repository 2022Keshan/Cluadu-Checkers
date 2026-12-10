import { CELLS, PLAYABLE_SQUARES, isPlayable, parseSquare, squareName } from './board';
import { applyMove, isGameOver } from './engine';
import { generateMoves, moveKey } from './moves';
import { stateFromPosition } from './state';
import type { Board, Color, GameState, Piece, Position } from './types';

/*
 * Save format (JSON). The game is stored as its start position plus the list of moves,
 * so deserialize can rebuild the full undo history by replaying every move through the
 * engine; any move that is not legal at its point rejects the whole file. The current
 * position is stored as well and must match the replay (detects tampering / truncation).
 */

export const SAVE_FORMAT = 'sri-lanka-checkers';
export const SAVE_VERSION = 1;
const MAX_INPUT_LENGTH = 2_000_000;
const MAX_MOVES = 20_000;

type PieceCode = 'i' | 'I' | 'e' | 'E';

export interface SaveData {
  readonly format: typeof SAVE_FORMAT;
  readonly version: typeof SAVE_VERSION;
  readonly rules: '1.0.0';
  readonly start: {
    readonly turn: Color;
    readonly quietPlies: number;
    readonly pieces: readonly (readonly [number, string, PieceCode])[];
  };
  readonly moves: readonly string[];
  /** 72 characters, one per playable square (a1-order of PLAYABLE_SQUARES): . i I e E */
  readonly position: string;
  readonly turn: Color;
  readonly quietPlies: number;
}

export type DeserializeResult =
  | { readonly ok: true; readonly state: GameState }
  | { readonly ok: false; readonly error: string };

const codeOf = (p: Piece): PieceCode =>
  p.color === 'ivory' ? (p.king ? 'I' : 'i') : p.king ? 'E' : 'e';

/** 72-character board string, handy for comparisons and tests. */
export function positionString(board: Board): string {
  return PLAYABLE_SQUARES.map((sq) => (board[sq] ? codeOf(board[sq]!) : '.')).join('');
}

export function toSaveData(state: GameState): SaveData {
  const pieces: [number, string, PieceCode][] = [];
  state.start.board.forEach((p, sq) => {
    if (p) pieces.push([p.id, squareName(sq), codeOf(p)]);
  });
  return {
    format: SAVE_FORMAT,
    version: SAVE_VERSION,
    rules: '1.0.0',
    start: { turn: state.start.turn, quietPlies: state.start.quietPlies, pieces },
    moves: state.history.map((h) => moveKey(h.move)),
    position: positionString(state.board),
    turn: state.turn,
    quietPlies: state.quietPlies,
  };
}

/** Serialises a game (start position + moves + current position) to a JSON string. */
export function serialize(state: GameState): string {
  return JSON.stringify(toSaveData(state));
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isColor = (v: unknown): v is Color => v === 'ivory' || v === 'ebony';
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 1e6;

/**
 * Restores a game from serialize() output (string or parsed object). Never throws:
 * corrupted, truncated, tampered or foreign data returns { ok: false, error }.
 */
export function deserialize(data: unknown): DeserializeResult {
  const fail = (error: string): DeserializeResult => ({ ok: false, error });
  try {
    let raw: unknown = data;
    if (typeof data === 'string') {
      if (data.length > MAX_INPUT_LENGTH) return fail('Save data too large');
      try {
        raw = JSON.parse(data);
      } catch {
        return fail('Save data is not valid JSON');
      }
    }
    if (!isObj(raw)) return fail('Save data must be an object');
    if (raw.format !== SAVE_FORMAT) return fail('Not a Sri Lanka Checkers save');
    if (raw.version !== SAVE_VERSION) return fail(`Unsupported save version: ${String(raw.version)}`);
    if (raw.rules !== '1.0.0') return fail('Save uses unsupported rules');
    const start = raw.start;
    if (!isObj(start)) return fail('Missing start position');
    if (!isColor(start.turn)) return fail('Bad start turn');
    if (!isCount(start.quietPlies)) return fail('Bad start quietPlies');
    if (!Array.isArray(start.pieces) || start.pieces.length > 60) return fail('Bad start pieces');

    const cells: (Piece | null)[] = new Array(CELLS).fill(null);
    for (const entry of start.pieces as unknown[]) {
      if (!Array.isArray(entry) || entry.length !== 3) return fail('Bad piece entry');
      const [id, name, code] = entry as unknown[];
      if (typeof id !== 'number' || !Number.isInteger(id) || id < 1 || id > 1000) return fail('Bad piece id');
      if (typeof name !== 'string') return fail('Bad piece square');
      let sq: number;
      try {
        sq = parseSquare(name);
      } catch {
        return fail(`Bad piece square: ${name}`);
      }
      if (!isPlayable(sq)) return fail(`Piece on non-playable square ${name}`);
      if (cells[sq]) return fail(`Two pieces on ${name}`);
      if (code !== 'i' && code !== 'I' && code !== 'e' && code !== 'E') return fail('Bad piece code');
      cells[sq] = Object.freeze({
        id,
        color: code === 'i' || code === 'I' ? 'ivory' : 'ebony',
        king: code === 'I' || code === 'E',
      });
    }
    const startPos: Position = Object.freeze({
      board: Object.freeze(cells),
      turn: start.turn,
      quietPlies: start.quietPlies,
    });
    let state: GameState;
    try {
      state = stateFromPosition(startPos);
    } catch (e) {
      return fail(`Invalid start position: ${(e as Error).message}`);
    }

    if (!Array.isArray(raw.moves) || raw.moves.length > MAX_MOVES) return fail('Bad move list');
    for (let i = 0; i < raw.moves.length; i++) {
      const key = raw.moves[i];
      if (typeof key !== 'string') return fail(`Bad move at ${i + 1}`);
      if (isGameOver(state)) return fail(`Move ${i + 1} played after the game ended`);
      const move = generateMoves(state).find((m) => moveKey(m) === key);
      if (!move) return fail(`Illegal move ${i + 1}: ${key}`);
      state = applyMove(state, move);
    }

    if (raw.position !== positionString(state.board)) return fail('Stored position does not match the moves');
    if (raw.turn !== state.turn) return fail('Stored turn does not match the moves');
    if (raw.quietPlies !== state.quietPlies) return fail('Stored counter does not match the moves');
    return { ok: true, state };
  } catch (e) {
    return fail(`Corrupted save data: ${(e as Error)?.message ?? 'unknown error'}`);
  }
}
