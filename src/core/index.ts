/**
 * Sri Lanka Checkers engine: public API (GDD 7.3).
 *
 *   createEngine(rules?)      -> Engine bound to the official rules (Version 1.0.0)
 *   createInitialState()      -> fresh standard game, Ivory to move
 *   legalMoves(state)         -> every legal full turn (compulsory capture applied; [] after game over)
 *   legalMovesFrom(state, sq) -> legal turns of the piece on sq
 *   isLegalMove(state, move)
 *   applyMove(state, move)    -> new immutable state (throws EngineError if illegal / game over)
 *   undo(state)               -> exact previous state
 *   statusOf(state)           -> ongoing | win (elimination, blockade) | draw (kings-only, fifty-ply)
 *   serialize(state)          -> JSON string
 *   deserialize(data)         -> { ok: true, state } | { ok: false, error } (never throws)
 *   moveKey(move)             -> "c3-d4" / "c3xe5xg7"
 *
 * This folder must stay free of React, React Native and Expo imports.
 */
import * as engine from './engine';
import { moveKey } from './moves';
import { resolveRules } from './rules';
import { deserialize, serialize } from './serialize';
import { createInitialState } from './state';
import type { Rules } from './types';

export * from './types';
export * from './board';
export { OFFICIAL_RULES, resolveRules } from './rules';
export { createInitialState, initialPosition, setupPosition, stateFromPosition, countPieces } from './state';
export type { SetupSpec } from './state';
export { moveKey, parseMoveKeyPath, sameMove, captureAvailable } from './moves';
export {
  statusOf,
  isGameOver,
  legalMoves,
  legalMovesFrom,
  isLegalMove,
  applyMove,
  undo,
  canUndo,
  chainOptions,
  previewChain,
} from './engine';
export type { ChainOptions } from './engine';
export { serialize, deserialize, positionString, toSaveData, SAVE_FORMAT, SAVE_VERSION } from './serialize';
export type { SaveData, DeserializeResult } from './serialize';

export interface Engine {
  readonly rules: Rules;
  readonly createInitialState: typeof createInitialState;
  readonly legalMoves: typeof engine.legalMoves;
  readonly legalMovesFrom: typeof engine.legalMovesFrom;
  readonly isLegalMove: typeof engine.isLegalMove;
  readonly applyMove: typeof engine.applyMove;
  readonly undo: typeof engine.undo;
  readonly statusOf: typeof engine.statusOf;
  readonly serialize: typeof serialize;
  readonly deserialize: typeof deserialize;
  readonly moveKey: typeof moveKey;
  readonly chainOptions: typeof engine.chainOptions;
  readonly previewChain: typeof engine.previewChain;
}

/** Creates an engine bound to the official rules. Any non-official rule value throws UNSUPPORTED_RULES. */
export function createEngine(rules?: Partial<Rules>): Engine {
  return Object.freeze({
    rules: resolveRules(rules),
    createInitialState,
    legalMoves: engine.legalMoves,
    legalMovesFrom: engine.legalMovesFrom,
    isLegalMove: engine.isLegalMove,
    applyMove: engine.applyMove,
    undo: engine.undo,
    statusOf: engine.statusOf,
    serialize,
    deserialize,
    moveKey,
    chainOptions: engine.chainOptions,
    previewChain: engine.previewChain,
  });
}
