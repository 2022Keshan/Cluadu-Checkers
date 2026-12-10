import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { createEngine, type GameState } from '../core';

/** One engine instance for the whole app, bound to the official rules. */
export const engine = createEngine();

const SAVE_KEY = 'slc.currentGame.v1';

export interface Players {
  ivory: string;
  ebony: string;
}

export const DEFAULT_PLAYERS: Players = { ivory: 'Player 1', ebony: 'Player 2' };

interface GameCtx {
  /** Current game, or null before one is started / restored. */
  game: GameState | null;
  players: Players;
  /** True once the saved game (if any) has been checked. */
  ready: boolean;
  newGame: (players?: Players) => void;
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
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(SAVE_KEY)
      .then((text) => {
        if (!alive || !text) return;
        const saved = JSON.parse(text) as { game?: unknown; players?: Players };
        const result = engine.deserialize(saved.game);
        if (result.ok) {
          setGameState(result.state);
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
      AsyncStorage.setItem(SAVE_KEY, JSON.stringify({ game: engine.serialize(game), players })).catch(() => {});
    } else {
      AsyncStorage.removeItem(SAVE_KEY).catch(() => {});
    }
  }, [game, players, ready]);

  const newGame = useCallback((p?: Players) => {
    if (p) setPlayers(p);
    setGameState(engine.createInitialState());
  }, []);
  const setGame = useCallback((next: GameState) => setGameState(next), []);
  const clearGame = useCallback(() => setGameState(null), []);

  const value = useMemo(
    () => ({ game, players, ready, newGame, setGame, clearGame }),
    [game, players, ready, newGame, setGame, clearGame],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useGame(): GameCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useGame must be used inside GameProvider');
  return v;
}
