import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

/**
 * Appearance and display settings only. Nothing here can change the rules of the game:
 * the engine (src/core) has no knowledge of these values.
 */
export interface Settings {
  boardTheme: string;
  pieceTheme: string;
  showCoordinates: boolean;
  showLegalMoves: boolean;
  showLastMove: boolean;
  reduceMotion: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  boardTheme: 'teak',
  pieceTheme: 'classic',
  showCoordinates: true,
  showLegalMoves: true,
  showLastMove: true,
  reduceMotion: false,
};

const KEY = 'slc.settings.v1';

interface Ctx {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  reset: () => void;
}

const SettingsContext = createContext<Ctx>({ settings: DEFAULT_SETTINGS, update: () => {}, reset: () => {} });

function sanitize(raw: unknown): Settings {
  const out = { ...DEFAULT_SETTINGS };
  if (raw && typeof raw === 'object') {
    for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
      const v = (raw as Record<string, unknown>)[k];
      if (typeof v === typeof DEFAULT_SETTINGS[k]) (out as Record<string, unknown>)[k] = v;
    }
  }
  return out;
}

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((text) => {
        if (text) setSettings(sanitize(JSON.parse(text)));
      })
      .catch(() => {});
  }, []);

  const persist = (s: Settings) => {
    AsyncStorage.setItem(KEY, JSON.stringify(s)).catch(() => {});
  };

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      persist(next);
      return next;
    });
  }, []);

  const reset = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
    persist(DEFAULT_SETTINGS);
  }, []);

  const value = useMemo(() => ({ settings, update, reset }), [settings, update, reset]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export const useSettings = () => useContext(SettingsContext);
