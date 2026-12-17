import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { BOT_LEVELS, type BotLevel } from '../ai/bot';
import { createEngine, type Color, type GameState } from '../core';

/** One engine instance for the whole app, bound to the official rules. */
export const engine = createEngine();

const SAVE_KEY = 'slc.currentGame.v1';

export interface Players {
  ivory: string;
  ebony: string;
}

export const DEFAULT_PLAYERS: Players = { ivory: 'Player 1', ebony: 'Player 2' };

/** Who plays on this phone: two people, or one person against the computer. */
export type Mode = { kind: 'local' } | { kind: 'bot'; level: BotLevel; human: Color };
const LOCAL: Mode = { kind: 'local' };

function readMode(raw: unknown): Mode {
  const m = raw as Partial<Extract<Mode, { kind: 'bot' }>> | undefined;
  if (m?.kind === 'bot' && BOT_LEVELS.includes(m.level!) && (m.human === 'ivory' || m.human === 'ebony')) {
    return { kind: 'bot', level: m.level!, human: m.human };
  }
  return LOCAL;
}

interface GameCtx {
  /** Current game, or null before one is started / restored. */
  game: GameState | null;
  players: Players;
  mode: Mode;
  /** True once the saved game (if any) has been checked. */
  ready: boolean;
  newGame: (players?: Players, mode?: Mode) => void;
  setGame: (next: GameState) => void;
  clearGame: () => void;
}

const Ctx = createContext<GameCtx | null>(null);

/**
 * Holds the current game for the app and persists it with the engine's own
 * serialize/deserialize, so a saved game is replayed and validated move by move on load.
 */
export function GameProvider({ children }: { children: React.ReactNode }) {
  const [game, setGameState] = useState<GameState | null>(null);
  const [players, setPlayers] = useState<Players>(DEFAULT_PLAYERS);
  const [mode, setMode] = useState<Mode>(LOCAL);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(SAVE_KEY)
      .then((text) => {
        if (!alive || !text) return;
        const saved = JSON.parse(text) as { game?: unknown; players?: Players; mode?: unknown };
        const result = engine.deserialize(saved.game);
        if (result.ok) {
          setGameState(result.state);
          setMode(readMode(saved.mode));
          if (saved.players && typeof saved.players.ivory === 'string' && typeof saved.players.ebony === 'string') {
            setPlayers(saved.players);
          }
        } else {
          AsyncStorage.removeItem(SAVE_KEY).catch(() => {});
        }
      })
      .catch(() => {})
      .finally(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (game) {
      AsyncStorage.setItem(SAVE_KEY, JSON.stringify({ game: engine.serialize(game), players, mode })).catch(() => {});
    } else {
      AsyncStorage.removeItem(SAVE_KEY).catch(() => {});
    }
  }, [game, players, mode, ready]);

  const newGame = useCallback((p?: Players, m?: Mode) => {
    if (p) {
      setPlayers(p);
      setMode(m ?? LOCAL);
    }
    setGameState(engine.createInitialState());
  }, []);
  const setGame = useCallback((next: GameState) => setGameState(next), []);
  const clearGame = useCallback(() => setGameState(null), []);

  const value = useMemo(
    () => ({ game, players, mode, ready, newGame, setGame, clearGame }),
    [game, players, mode, ready, newGame, setGame, clearGame],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useGame(): GameCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useGame must be used inside GameProvider');
  return v;
}
