# Sri Lanka Checkers: Milestone Log

The GDD (`docs/GAME_DESIGN_DOCUMENT.md`) is authoritative. This log records what each milestone
delivered, how it was accepted and what the tests showed. This repository was rebuilt from
scratch on 2026-12-11 (the earlier M3.5 repository was not available), so M3.1-M3.5 were
re-implemented here together with M3.6-M3.7.

Commands: `npm test` (all tests), `npm run coverage` (tests + coverage for `src/core`),
`npm run typecheck`.

---

## M3.1 Board, coordinates, initial state
**Scope.** 12x12 geometry (`src/core/board.ts`), squares a1..l12 with a=1..l=12, playable when
column + row is odd, square names <-> indices, precomputed diagonal rays; initial state
(`src/core/state.ts`): 30 Ivory men on rows 1-5, 30 Ebony men on rows 8-12, ids 1-30 / 31-60,
Ivory to move; immutable (frozen) state; custom positions for scenarios (`setupPosition`).

**Acceptance criteria.**
- 72 playable / 72 unplayable squares, 6 per row.
- GDD table: a1 unplayable, l1 playable, a12 playable, l12 unplayable, f7 playable.
- 30 men each on rows 1-5 / 8-12, rows 6-7 empty; generated identically every time.
- Invalid positions (unplayable squares, duplicates, > 30 per side, bad fields) rejected.

**Tests.** `tests/core/m3_1-board.test.ts`: 13 tests, all passing.

## M3.2 Men movement and basic captures
**Scope.** `src/core/moves.ts`: men move one square diagonally forward; capture an adjacent
opponent forward or backward onto the empty square beyond; compulsory capture across the
whole side (quiet moves are removed whenever any capture exists).

**Acceptance criteria.** No backward/sideways/long ordinary man moves; backward captures
allowed; landing must be empty and on the board; no capture at a distance or over own piece;
several capturing pieces all offered; exactly-one-move and no-move positions handled.

**Tests.** `tests/core/m3_2-men.test.ts`: 14 tests, all passing.

## M3.3 Capture chains and promotion timing
**Scope.** Depth-first chain generation: the origin is vacated, jumped pieces stay on the board
(blocking) and can never be jumped twice, the same piece must continue while any capture
exists, every complete sequence is legal (longest not required). Promotion only if the turn
ends on the far row; a man touching the far row mid-chain continues and finishes as a man.
A `Move` is a whole turn (`path` + `captures`), so apply and undo are atomic.
UI helpers `chainOptions(state, partialPath)` and `previewChain(state, partialPath)` expose the
legal next steps of a chain, derived only from `legalMoves`.

**Acceptance criteria.** Mandatory continuation; branching chains; shorter capture allowed
when a longer exists; direction change; chain returning to its origin; no double capture;
captured pieces removed together at the end; mid-chain far row does not promote; quiet move
or chain ending on far row promotes (both colours).

**Tests.** `tests/core/m3_3-chains.test.ts`: 13 tests, all passing.

## M3.4 Flying kings
**Scope.** Kings move any distance on clear diagonals in all four directions, capture exactly
one opponent at a distance with a choice of every empty landing square beyond it, change
direction in chains; friendly pieces, two pieces in a row and already-captured pieces block.

**Acceptance criteria.** 21 moves from f7 on an open board; friendly/opponent blocking; all
landing squares listed and stopped by the next occupied square; landing choice decides whether
the chain continues (a landing with a further capture cannot end the turn); captured piece
blocks a later line/landing; a king never promotes again.

**Tests.** `tests/core/m3_4-kings.test.ts`: 13 tests, all passing.

## M3.5 Apply, undo, game status
**Scope.** `src/core/engine.ts`: `applyMove` (validates against the legal list, removes captures
at the end, promotes, updates the fifty-ply counter, flips the turn, appends history), `undo`
(returns the exact previous state object), `statusOf` with precedence
elimination > blockade > kings-only draw > fifty-ply draw; no moves after game over.

**Acceptance criteria.** Immutability; illegal / malformed moves rejected; win right after a
capture; blockade after a move and at the start of a turn; kings-only draw; fifty-ply draw and
reset by man moves and captures; elimination beats kings-only, blockade beats fifty-ply and
kings-only; game over blocks moves (`GAME_OVER`); undo after capture, after promotion,
consecutive undos to the start, undo from a finished game.

**Tests.** `tests/core/m3_5-apply-undo-status.test.ts`: 18 tests, all passing.

## M3.6 Serialisation and public API
**Scope.** `src/core/serialize.ts`: JSON save = start position (ids, kings) + move keys + current
position/turn/counter. `deserialize` never throws; it validates every field, rebuilds the full
history by replaying each move through the engine (illegal moves, moves after game over,
tampered position/turn/counter all rejected). `src/core/index.ts` exposes the GDD 7.3 API:
`createEngine(rules?)`, `createInitialState`, `legalMoves`, `legalMovesFrom`, `isLegalMove`,
`applyMove`, `undo`, `statusOf`, `serialize`, `deserialize`, `moveKey` (plus chain helpers).
`createEngine` accepts only the official Version 1.0.0 rules.

**Acceptance criteria.** Round-trip with history (undo works after restore), custom starts,
kings and finished games; 29 corrupted-data cases rejected; 2,000 random byte mutations never
throw; `src/core` imports nothing outside itself (no React / Expo).

**Tests.** `tests/core/m3_6-serialize-api.test.ts`: 40 tests, all passing.

## M3.7 Scenarios, performance, coverage
**Scope.** Scripted scenarios, random-playout fuzz and performance tests.

**Acceptance criteria / results.**
- Fuzz 1: 2,000 random full games from the opening (322,752 plies). Every ply: compulsory
  capture respected, piece counts change by exactly the captures, `undo` returns the previous
  state; deep invariant checks (ids unique, playable squares only, no unpromoted man on its far
  row, chain helper agrees with every move) on a subset; serialize round-trip and full undo to
  the start. Outcomes: 1,838 elimination, 102 blockade, 60 kings-only.
- Fuzz 2: 500 random king-rich endgames with full checks: all four end conditions reached
  (elimination, blockade, kings-only, fifty-ply), full undo back to the start.
- Performance: opening and busy midgame < 2 ms (measured ~0.02 ms); 300 random king-heavy
  positions (8 v 4 kings + men): worst 0.38 ms, up to 1,094 legal moves, chains up to 12
  captures; budget 10 ms.
- Coverage (`npm run coverage`, v8, `src/core`): **100 % lines, 100 % statements, 100 %
  functions, 99.3 % branches** (threshold 95 % lines enforced in `vitest.config.mts`).

**Tests.** `tests/core/m3_7-scenarios-perf-fuzz.test.ts`: 8 tests, all passing.
**Total engine suite: 119 tests, 7 files, all passing.**

### Rule interpretations used by the engine (resolved ambiguities)
1. **King landing choice vs continuation.** After a king's jump, every empty square beyond the
   captured piece is a landing choice. If a further capture exists from the chosen landing, the
   chain must continue; a landing with no further capture ends the turn even if another landing
   would have allowed more captures (consistent with "longest capture not required").
2. **Chain end.** A sequence is complete exactly when the moving piece has no further capture
   from its last landing (captured pieces still on the board, origin empty).
3. **Captured pieces block lines** as well as landings: a king cannot fly over a piece already
   taken in the same chain, so it cannot reverse back across it.
4. **Men and captured squares.** A man's landings and its victims lie on different diagonal
   sub-lattices, so a man can never need to land on a captured square; blocking matters for kings.
5. **Mid-chain man** keeps man capture rules (adjacent jumps only, both directions) for the rest
   of the chain even after touching the far row.
6. **Status precedence:** side to move has no pieces -> opponent wins (elimination); side to move
   has no legal move -> opponent wins (blockade, also at the start of a turn and also with
   kings only); only then kings-only draw, then fifty-ply draw.
7. **Fifty-ply counter:** counts consecutive plies; a man move or any capture resets it to 0; a
   quiet king move adds 1; the draw applies when it reaches 50.
8. **Kings-only draw** applies the moment neither side has a man, even if one side has more kings.
9. **Starting-side choice** in the New Game screen only decides which player sits on Ivory;
   Ivory is always at the bottom and always moves first.
10. **Undo during a partially entered chain** (UI only) cancels the unfinished chain; engine
    state never contains a mid-chain position.
