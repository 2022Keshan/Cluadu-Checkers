import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Square } from '../core';
import { OnlineLink, type LinkStatus, type Session } from '../online/client';
import { onlineUrl } from '../online/config';
import type { ClientMessage, RoomView, SeatChoice, ServerMessage } from '../online/protocol';

const SESSION_KEY = 'slc.online.v1';

interface OnlineCtx {
  available: boolean;
  status: LinkStatus;
  room: RoomView | null;
  error: string | null;
  create: (name: string, seat: SeatChoice) => void;
  join: (code: string, name: string) => void;
  play: (ply: number, path: readonly Square[]) => void;
  resign: () => void;
  rematch: () => void;
  /** Leaves the room (counts as resigning while a game is running). */
  leave: () => void;
}

const Ctx = createContext<OnlineCtx | null>(null);

/** The online room. The server owns the game; this only shows what it sends and passes moves on. */
export function OnlineProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<LinkStatus>('off');
  const [room, setRoom] = useState<RoomView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const link = useRef<OnlineLink | null>(null);
  const available = onlineUrl() !== null;

  const getLink = useCallback((): OnlineLink | null => {
    if (link.current) return link.current;
    const url = onlineUrl();
    if (!url) return null;
    const forget = () => {
      AsyncStorage.removeItem(SESSION_KEY).catch(() => {});
      setRoom(null);
    };
    const onMessage = (m: ServerMessage) => {
      if (m.t === 'joined') {
        AsyncStorage.setItem(SESSION_KEY, JSON.stringify({ code: m.code, token: m.token })).catch(() => {});
      } else if (m.t === 'room') {
        setError(null);
        setRoom(m.room);
      } else if (m.t === 'error') {
        if (m.code === 'ILLEGAL') return; // the server sends the real position right after
        setError(m.message);
        if (m.code === 'NO_ROOM') forget();
        // Nothing to stay connected for if we did not get a seat.
        if (m.code !== 'BAD_MESSAGE') link.current?.stop();
      }
    };
    link.current = new OnlineLink(url, {
      onStatus: setStatus,
      onMessage,
      onUnreachable: () => setError('Could not reach the game server. Check your internet and try again.'),
    });
    return link.current;
  }, []);

  // After the app was closed in the middle of a game, take the seat back.
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(SESSION_KEY)
      .then((text) => {
        if (!alive || !text) return;
        const s = JSON.parse(text) as Session;
        if (typeof s.code === 'string' && typeof s.token === 'string') getLink()?.resume(s);
      })
      .catch(() => {});
    return () => {
      alive = false;
      link.current?.stop();
      link.current = null;
    };
  }, [getLink]);

  const begin = useCallback(
    (msg: ClientMessage) => {
      setError(null);
      setRoom(null);
      getLink()?.start(msg);
    },
    [getLink],
  );
  const create = useCallback((name: string, seat: SeatChoice) => begin({ t: 'create', name, seat }), [begin]);
  const join = useCallback((code: string, name: string) => begin({ t: 'join', code, name }), [begin]);
  const play = useCallback((ply: number, path: readonly Square[]) => {
    link.current?.send({ t: 'move', ply, path: [...path] });
  }, []);
  const resign = useCallback(() => void link.current?.send({ t: 'resign' }), []);
  const rematch = useCallback(() => void link.current?.send({ t: 'rematch' }), []);
  const leave = useCallback(() => {
    link.current?.send({ t: 'leave' });
    link.current?.stop();
    AsyncStorage.removeItem(SESSION_KEY).catch(() => {});
    setError(null);
    setRoom(null);
  }, []);

  const value = useMemo(
    () => ({ available, status, room, error, create, join, play, resign, rematch, leave }),
    [available, status, room, error, create, join, play, resign, rematch, leave],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useOnline(): OnlineCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useOnline must be used inside OnlineProvider');
  return v;
}
