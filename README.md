# Sri Lanka Checkers

An Android board game with three modes (bot, 2 players on one phone, online) (Expo / React Native / TypeScript) for a modern family
variant of Sri Lankan Dām: 12 × 12 board, 30 men each, compulsory capture (longest not required),
capture chains with men capturing backward, flying kings, promotion only when the turn ends on the
far row, wins by elimination or blockade, fifty-ply and kings-only draws, unlimited undo.

The authoritative spec is [`docs/GAME_DESIGN_DOCUMENT.md`](docs/GAME_DESIGN_DOCUMENT.md). Milestone
log, test results and rule interpretations: [`docs/MILESTONES.md`](docs/MILESTONES.md).

## Play it on an Android phone (Expo Go)

1. Install **Expo Go** from the Google Play Store (it must support Expo SDK 58).
2. On the computer, in this folder:
   ```bash
   export PATH=~/.local/node/bin:$PATH   # Node location on this Mac
   npm install                            # first time only
   npx expo start
   ```
3. Open Expo Go on the phone and scan the QR code shown in the terminal. The phone and the computer
   must be on the same Wi-Fi. If the network blocks it, use `npx expo start --tunnel`.

The game is saved on the phone after every move and offered as "Continue Game" on the menu.

To try it in a desktop browser instead: `npx expo start --web`.

## Commands

| Command | What it does |
|---|---|
| `npm test` | All unit tests (engine + rules diagrams), Vitest |
| `npm run coverage` | Tests with coverage for `src/core` (fails under 95 % lines) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | `expo lint` |
| `npx expo-doctor` | Expo project health checks |
| `npm run export:web` | Static web build in `dist/` |
| `npm run e2e:gen` | Regenerates `e2e/scripted-game.json` (a seeded engine-played game) |
| `npm run e2e:serve` then `npm run e2e` | Serves `dist/` on :5470 and plays the scripted game in Chromium with Playwright, saving phone-size screenshots to `docs/screenshots/` |

`e2e/play.mjs` loads Playwright from `PLAYWRIGHT_PATH` (default `/Users/animus/reels/node_modules/playwright`).

## Game modes

- **Play the Bot** (`src/ai/bot.ts`): Easy, Medium, Hard. Alpha-beta search over the engine's own legal moves, time-limited.
- **2 Players**: same phone, as in version 1.
- **Play Online**: one player gets a 5-letter code, the other types it in. `server/` is a small Node WebSocket
  server that owns every game and checks each move with the same engine. Reconnect, resign, rematch
  (sides swap), and a win after the other player is gone for 3 minutes. Games live in memory, so a server restart ends them.

Online needs the server running:

```bash
cd server && npm install && npm run build && npm start     # port 5480, or PORT=...
```

In development the app finds it on the same computer. For a release build, host the server behind HTTPS and
build the app with `EXPO_PUBLIC_ONLINE_URL=wss://your-server`. Without it the online screen says it is not switched on.

Browser test of the bot and online modes: `npm run e2e:serve`, then `node e2e/modes.mjs`.

## Architecture

```
src/
  core/      Pure TypeScript rules engine. No React / React Native / Expo imports (enforced by a test).
    board.ts      coordinates (a1..l12, playable when column + row is odd), diagonal rays
    state.ts      initial position, custom positions, validation, piece counts
    moves.ts      move generation: men, chains, flying kings, compulsory capture, moveKey
    engine.ts     applyMove, undo, statusOf, legalMoves, chain-stepping helpers for the UI
    serialize.ts  save format (start position + move list), validating deserialize
    rules.ts      the official Version 1.0.0 rules as data (createEngine accepts only these)
    index.ts      public API (GDD 7.3)
  game/      App glue: GameProvider (current game + AsyncStorage persistence via serialize),
             useGameController (taps -> engine calls, animation lock), settings, rules diagrams
  ui/        Board (Views + react-native-svg), PieceGraphic, shared components, themes
  app/       expo-router screens: menu, new game, game, rules, settings, about
tests/       Vitest suites per milestone (tests/core/m3_*.test.ts) and rules-diagram tests
e2e/         Playwright browser run and scripted-game generator
```

Key design points:

- **One source of truth.** The UI never decides legality. Selectable pieces, legal-move dots and the
  next squares of a capture chain all come from `legalMoves` / `chainOptions`.
- **A move is a whole turn.** `Move = { path, captures }`; a chain is applied and undone atomically.
  The player enters a chain one landing at a time; the partial path exists only in the controller.
- **Immutable state.** Every move returns a new frozen state that keeps the previous state in its
  history, so `undo` returns the exact earlier object.
- **Rules screen diagrams** are live engine positions rendered by the same board component.
- **Settings** change only appearance and display, never rules.

### Engine API

```ts
import { createEngine } from './src/core';
const e = createEngine();             // official rules v1.0.0
let s = e.createInitialState();
const moves = e.legalMoves(s);        // compulsory capture applied; [] after game over
s = e.applyMove(s, moves[0]);
e.statusOf(s);                        // { kind: 'ongoing' | 'win' | 'draw', ... }
s = e.undo(s);
const saved = e.serialize(s);
const r = e.deserialize(saved);       // { ok: true, state } | { ok: false, error }, never throws
e.moveKey(moves[0]);                  // "b5-c6", captures "c2xe4xc6"
```
