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

---

## M4 Gameplay interface and board rendering
**Scope.** `src/ui/Board.tsx`, `src/ui/PieceGraphic.tsx`, `src/ui/theme.ts`. 12 × 12 board drawn
with react-native-svg (dark wood playable squares with grain, light non-playable squares, dark
frame with brass inner border, a–l / 1–12 labels), pieces as turned ivory / ebony discs (men one
layer; kings two stacked layers with a crown), overlays for selection, legal-move dots (capture
landings in red), chain path, captured-piece markers, last move and "must capture" rings.
Pieces glide between squares (Animated); captured pieces fade at the end of the chain; a crown
pops in on promotion. Three board themes, two piece themes.

**Acceptance criteria.** All 72 playable squares tappable (testIDs `square-<name>`); men and
kings distinct at all sizes; Ivory at the bottom; animations never accept a second move.

**Tests.** Visual checks in the M7 browser run (screenshots 03-09). Fixed during M7: SVG
gradient ids were document-global on web, so a board on a hidden screen swallowed the
references and the game board rendered without squares; ids are now unique per instance.

## M5 Connect UI to engine
**Scope.** `src/game/GameProvider.tsx` (current game, players, AsyncStorage persistence through
`serialize` / `deserialize`, corrupted saves discarded), `src/game/useGameController.ts` (tap
piece -> legal destinations from the engine; tap landing -> next chain step from `chainOptions`;
complete path -> `applyMove`; input locked while a hop / fade animation runs; undo cancels an
unfinished chain first, then undoes whole turns; restart), `src/app/game.tsx` (player cards with
pieces remaining and active-turn highlight, status line "Ivory's turn" / "Capture required" /
"Continue capturing", toast "King promoted", Undo / Restart (with confirmation) / Rules / Menu,
result dialog with Play Again / Undo Last Move / View Board / Main Menu).

**Acceptance criteria.** UI never computes legality; opponent pieces cannot be selected;
tapping a non-capturing piece when a capture is compulsory says "Capture required"; mid-chain the
same piece stays selected with its next landings; no moves after game over.

**Tests.** Covered end to end by the M7 browser run (15 checks).

## M6 Menus, rules screen, settings
**Scope.** Main menu (Sri Lanka Checkers, Play Game prominent, Continue Game when a saved game
exists, Rules of the Game, Settings, About); New Game (local two-player, player names, swap
seats = who sits on Ivory, rule summary, Begin); Rules screen with 10 sections and 11 diagrams
from `src/game/rulesDiagrams.ts`, each a real engine position with destinations / chains /
promotion results computed by the engine and captions carrying engine-derived numbers;
Settings (board theme, piece theme, coordinates, legal-move dots, last-move highlight, reduce
motion; persisted; never rules); About.

**Tests.** `tests/app/rulesDiagrams.test.ts`: 2 tests (diagrams build from legal positions;
captions match engine results, e.g. 21 king squares, 5 landing squares, "still a man").

## M7 Local gameplay testing and refinement
**Scope.** Web export + Playwright (`e2e/play.mjs`) at phone size 412 × 915 (2× pixels):
plays an 83-ply engine-generated game (seed 1894, `e2e/scripted-game.json`) entirely by tapping
squares, including capture chains, a promotion and a blockade win; then undo from the result,
restart with confirmation, compulsory-capture messages, rules, settings, about, a kings-only
draw from an injected save, and a corrupted save.

**Results.** 15/15 browser checks passed, no page errors:
menu items; Ivory to move with 30 each; opponent piece rejected; "Continue capturing" mid-chain;
"King promoted"; game ends "Ivory wins" (blockade); undo after game over; replay wins again;
restart resets; "Capture required" status and notice; kings-only "Draw"; corrupted save ignored.
`npx tsc --noEmit` clean; `npx expo lint` clean (after fixing React-compiler lint findings:
Animated values via `useState`, rules figures as a render function, result-dialog state without
an effect); `npx expo-doctor` 20/20 checks passed; unit tests 121/121.

Layout fixes: board on a hidden stack screen breaking SVG gradients (above); gameplay column
re-centred so cards, status and board sit together on tall phones.

Screenshots (`docs/screenshots/`): 01-menu, 02-new-game, 03-gameplay-start,
04-selected-legal-moves, 05-capture-chain, 06-king-promoted, 07-king-on-board, 08-result-win,
09-final-board, 10-restart-confirm, 11-capture-required, 12-rules-top, 13-rules-chains,
14-rules-kings, 15-settings, 16-about, 17-result-draw.

**Not yet done (M8 / device):** test on a physical Android phone through Expo Go; sound; app icon
and splash artwork (Expo template images are still in `assets/`).

## Game modes (2026-12-12, boss request)

Play the Bot (3 levels), 2 Players, Play Online (room codes, own server in `server/`). Branch `feature/game-modes`.
138 unit tests, 15/15 original browser checks, 22/22 new browser checks (`e2e/modes.mjs`, two separate browsers).
Bot strength at 60 ms a move: Medium won 10 of 10 against Easy, Hard won 8 of 8 against Medium.
Not done: server is not hosted, nothing run on a real Android phone, no matchmaking with strangers.
