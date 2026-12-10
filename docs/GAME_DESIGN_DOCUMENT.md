# Sri Lanka Checkers — Master Game Design Document (GDD)

Source: the boss's brief via Telegram, 2026-12-11 (messages 3170-3176). This is the authoritative reference. Milestone plans explain how to implement parts of it; they never redefine the game. Image captions pasted with the brief were dropped.

## 1. Identity and vision
- Name: **Sri Lanka Checkers**. A digital adaptation of a modern family variant of traditional Sri Lankan Dām, with its own rules, board geometry and identity. Not a generic checkers app.
- Easy for new players, deep enough for experienced ones. Preserve the defined Dām rules; never adopt international rules automatically.
- Vision: digitise the variant accurately; realistic two-player board-game feel; accessible rules; smooth touch; legal moves and compulsory captures enforced automatically; men, kings, multi-capture strategy; expandable to AI and online without rewriting the engine.

| Item | Initial direction |
|---|---|
| Primary platform | Android |
| Framework | Expo / React Native |
| Language | TypeScript |
| Initial testing | Expo Go |
| Initial mode | Local two-player |
| Engine | Independent, pure TypeScript |
| Internet | Not required |
| Accounts | Not required |

## 2. Board and setup
- 12 × 12 board, 144 cells: 72 playable dark squares, 72 non-playable light squares.
- Each player has 30 pieces on 5 rows; the 2 middle rows are empty. Pieces only on playable squares.
- Sides: **Ivory** (light) starts at the bottom and moves first; **Ebony** (dark) at the top.
- Initial board always generated identically.
- Coordinates: columns a–l left→right from Ivory's seat; rows 1–12 bottom→top. a1 = bottom-left, l12 = top-right. A square is playable by the defined even-parity rule.

| Square | Meaning |
|---|---|
| a1 | bottom-left, unplayable |
| l1 | bottom-right, playable |
| a12 | top-left, playable |
| l12 | top-right, unplayable |
| f7 | playable |

(With a=1…l=12: playable when column+row is odd. Check: l1 = 12+1 = 13 playable; a1 = 2 unplayable; a12 = 13 playable; f7 = 6+7 = 13 playable.)
- Coordinates never change with rotation, perspective, or save/restore.

## 3. Official rules — Version 1.0.0 (authoritative, not optional)
These describe the selected family variant; the app must not claim every regional Dām follows them.

### 3.1 Men
- Move one square diagonally forward to an empty playable square. No horizontal, vertical or backward ordinary moves.
- Capture by jumping an adjacent diagonal opponent piece to the empty square immediately beyond, **forward or backward**.

### 3.2 Compulsory capture
- If any legal capture exists anywhere, the player must capture; ordinary moves are not allowed.
- **Longest capture NOT required**: any complete legal capture sequence is permitted.

### 3.3 Capture chains
- Once a piece starts capturing, the same piece continues until no further capture is possible; the turn cannot end while it has another capture.
- Direction may change between jumps; each jump must be legal.
- A piece captured in the chain cannot be captured again.
- Captured pieces stay on the board until the chain finishes and keep blocking landing squares. The moving piece's origin square becomes free once it leaves.
- All captured pieces are removed simultaneously at the end of the chain.

### 3.4 Kings (flying kings)
- Move diagonally in all four directions any number of empty squares, stopping on any empty square of a clear diagonal.
- Capture from a distance: along a diagonal pass over exactly one opponent piece and land on any empty square beyond it (choice of landing squares).
- May change direction between captures in a chain.
- Cannot pass through friendly pieces, or more than one uncaptured opponent piece in one jump; landing must be empty; captured pieces block until chain end; same piece cannot be captured twice. A king never promotes again.

### 3.5 Promotion
- A man reaching the opponent's farthest row becomes a king only when its turn **ends** there.
- Reaching the far row mid-chain does not promote; it finishes the chain as a man.

### 3.6 Winning
- Opponent has no pieces, or opponent has no legal move (blockade). Both detected automatically.

### 3.7 Draws
- A. **Fifty-ply rule**: draw after 50 plies (25 per side) without a capture or a man move. Man moves and captures reset the counter; quiet king moves don't.
- B. **King-only**: immediate draw when neither side has any men left (any number of kings each).
- **Victory precedence**: check elimination/blockade before draws.

### 3.8 Summary
| Feature | Rule |
|---|---|
| First player | Ivory |
| Clock | None |
| Undo | Unlimited |
| Repetition draw | Not included |
| Longest capture required | No |
| Men capture | Forward and backward |
| Kings capture | All four diagonals |
| Mid-chain promotion | Not allowed |
| Captured-piece removal | End of complete chain |
| Moves after game over | Not allowed |

## 4. Modes
1. **Local two-player — first release, required.** Same device, Ivory first, alternate until win/draw. Needs: full board, correct pieces, active-turn highlight, tap selection, legal destinations, compulsory capture, chain guidance, promotion display, auto win/draw, unlimited undo, restart, final result. It must always be clear whose turn it is and whether another capture is required.
2. Play vs computer — future. Player picks a side. Proposed levels Beginner/Easy/Medium/Hard/Expert. Same engine and rules; never an illegal move.
3. Online multiplayer — future, only after local is stable: private rooms, room codes, invites, matchmaking, state sync, authoritative server validation, reconnect, abandonment detection, connection status.
4. Learning/practice — optional future: interactive tutorial, movement/capture/chain/flying-king demos, practice positions, challenges.

## 5. Interface and UX
Polished board game, not a tech demo.
- **Main menu**: Sri Lanka Checkers · Play Game (most prominent) · Rules of the Game · Settings · About. Play Game → local setup or straight into a local game.
- **New game**: start local game, optional starting-side choice (without changing rule definitions; default Ivory bottom, first), confirm rules, begin.
- **Gameplay screen**: (A) info — current player, turn indicator, pieces remaining per side, status; (B) board — 12×12, 72 playable, men vs kings distinct, selected highlight, legal-move and capture-sequence indicators; (C) controls — Undo, Restart, Rules, Menu; (D) notifications — "Ivory's turn", "Ebony's turn", "Capture required", "Continue capturing", "King promoted", "Ivory wins", "Ebony wins", "Draw" (clear, unobtrusive).
- **Touch**: tap own piece → highlight → show legal destinations → tap destination → move. If more captures are required, keep the same piece selected and show next options. Never select opponent/inactive pieces. Drag later; tap-tap is primary.
- **Undo**: unlimited; restores exact board, active player, captured pieces, promotion status, counters/draw info; consecutive undos; never partial; no invalid mid-chain states.
- **Restart**: confirm; initial board, 30 each, Ivory to move, counters reset, history cleared, status reset.
- **Rules screen**: setup, movement, captures, compulsory capture, chains, kings, promotion, winning, draws, with diagrams. Must match the engine; never a separately maintained conflicting copy.
- **Settings**: sound (later), board/piece appearance, display. Never change rules.

## 6. Visual identity
Premium traditional board-game look: high-contrast playable squares, ivory and ebony pieces, elegant type, minimal clutter, smooth restrained animation, consistent spacing. Board: dark playable, light non-playable, contrasting border, subtle selection. Pieces: men single-layer; kings double-layer/crown, visible at all sizes. Animations (move, capture, promotion, selection, win) communicate, never delay, never allow a second move before the first completes.

## 7. Architecture
- Engine independent of UI; engine knows rules and state; UI displays and collects input.
- Layers: Mobile app (React Native/Expo: screens, board, touch, menus, animation) → Engine (pure TS: state, legal moves, captures, kings, promotion, status, undo) → Persistence (serialise, deserialise, saved games, history).
- Engine controls: initial board, coordinates, piece IDs, legal movement, compulsory capture, chains, flying kings, promotion, move application, undo, win, draw, game-over protection, serialisation/restore. Single source of truth.
- Immutable state; every move yields a new state.
- Public API (documented and tested): `createEngine(rules?)`, `createInitialState()`, `legalMoves(state)`, `legalMovesFrom(state, square)`, `isLegalMove(state, move)`, `applyMove(state, move)`, `undo(state)`, `statusOf(state)`, `serialize(state)`, `deserialize(data)`, `moveKey(move)`. UI never computes legality itself.
- Boundaries: `src/core` pure logic (no React Native/Expo deps) · UI components · screens · game controller (input → engine) · persistence · tests.

## 8. Edge cases (all need automated tests)
No legal moves; exactly one legal move; several pieces able to capture; branching chains; king with several landing squares; chain changing direction; chain returning to its origin square; captured piece blocking a later landing; reaching promotion row mid-chain; win immediately after a capture; draw condition true at the same time as a win; undo right after a capture; undo after promotion; consecutive undos; move attempts after game over; invalid/corrupted save data.

## 9. Roadmap (each milestone: scope, acceptance criteria, automated tests, local validation, code review, commit on `develop`, explicit approval; `main` protected)
| Stage | Scope | Status (per brief) |
|---|---|---|
| M1 | Project and repo foundation | Completed |
| M2 | Official rules and spec | Completed |
| M3.1 | Board, coordinates, initial state | Approved |
| M3.2 | Men movement and basic captures | Approved |
| M3.3 | Capture chains and promotion timing | Approved |
| M3.4 | Flying kings | Approved |
| M3.5 | Apply, undo, game status | Approved |
| M3.6 | Serialisation and public API | Next |
| M3.7 | Scenarios, performance, coverage | Pending |
| M4 | Gameplay interface and board rendering | Future |
| M5 | Connect UI to engine | Future |
| M6 | Menus, rules screen, settings | Future |
| M7 | Local gameplay testing and refinement | Future |
| M8 | Release preparation | Future |

## 10. First-release scope
Required: full 12×12 board, 30 each, correct Dām rules, movement and capture, compulsory capture, full chains, flying kings, correct promotion, win/draw detection, local two-player, touch controls, legal-move highlighting, unlimited undo, restart, rules screen, clear turn indicators, result screen, stable on Android.
Not required: AI, online, accounts, matchmaking, leaderboards, cloud sync, payments/subscriptions, rankings.

## 11. Quality standards
- Correctness: every rule enforced; no illegal moves; no bypassed compulsory captures; chains finish correctly; flying-king rules; correct promotion timing; accurate win/draw.
- Reliability: no crashes, corrupted states, duplicated or lost pieces; exact undo; exact restart; invalid input handled safely.
- Performance: immediate interaction, smooth movement, efficient move generation, non-blocking animation, reliable on supported Android devices.
- Maintainability: consistent TypeScript, independent core, one authoritative rules definition, clear functions, critical behaviour tested, new features never silently alter rules.

## 12. Long-term vision
AI opponent with adjustable difficulty; online multiplayer; profiles, history, rankings, tournaments; tutorials, puzzles, challenges — all on the same authoritative engine.

## 13. Master principles (never violate)
1. The approved Sri Lankan Dām rules are authoritative; no international rules, no invented rules.
2. Board always 12 × 12 with 72 playable dark squares.
3. Each player starts with 30 men.
4. Ivory starts at the bottom and moves first.
5. Capture is compulsory; longest sequence is not mandatory.
6. A capture chain must be completed before the turn ends.
7. Captured pieces stay on the board during the chain and are removed at its end.
8. Men capture forward and backward though they move forward only.
9. Kings are flying kings with long diagonal movement and multiple landing squares.
10. Promotion only at the end of the complete turn.
11. Elimination and blockade take priority over draws.
12. The engine is the single source of truth; the UI never determines legal moves.
13. All state changes reliable and reversible.
14. Initial release is local two-player; future modes must not compromise it.
15. No unapproved changes to rules, dependencies, architecture or scope.
16. Every milestone tested and reviewed before approval.

## 14. Product definition
A polished Android game where two people open the app, start a game, always know whose turn it is, make legal moves, perform complex capture chains, promote to kings, win or draw by the official rules, undo mistakes and play again — backed by an engine that handles every rule and edge case. First priority: build the correct game on a strong foundation.
