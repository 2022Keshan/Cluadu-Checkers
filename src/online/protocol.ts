import type { Color } from '../core/types';

/*
 * Messages between the app and the game server. Shared by both sides; pure TypeScript.
 * The server owns the game: the app only ever sends the path it wants to play.
 */

export const CODE_LENGTH = 5;
/** No 0/O, 1/I/L: codes are read out loud and typed by hand. */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const MAX_NAME = 18;

export type SeatChoice = Color | 'random';

export type ClientMessage =
  | { t: 'create'; name: string; seat: SeatChoice }
  | { t: 'join'; code: string; name: string }
  | { t: 'rejoin'; code: string; token: string }
  | { t: 'move'; ply: number; path: number[] }
  | { t: 'resign' }
  | { t: 'rematch' }
  | { t: 'leave' }
  | { t: 'ping' };

export type ResultReason = 'elimination' | 'blockade' | 'kings-only' | 'fifty-ply' | 'resigned' | 'abandoned';

export interface RoomResult {
  winner: Color | null;
  reason: ResultReason;
}

export interface SeatView {
  name: string;
  connected: boolean;
}

export interface RoomView {
  code: string;
  /** Goes up by one for every rematch. */
  gameNo: number;
  /** The receiver's own colour (seats swap on a rematch). */
  you: Color;
  phase: 'waiting' | 'playing' | 'over';
  players: Record<Color, SeatView | null>;
  /** engine.serialize output. */
  game: string;
  result: RoomResult | null;
  /** Colours that asked for a rematch. */
  rematch: Color[];
}

export type ErrorCode = 'BAD_MESSAGE' | 'NO_ROOM' | 'ROOM_FULL' | 'ILLEGAL' | 'BUSY';

export type ServerMessage =
  | { t: 'joined'; code: string; token: string }
  | { t: 'room'; room: RoomView }
  | { t: 'error'; code: ErrorCode; message: string }
  | { t: 'pong' };

export const cleanName = (raw: string): string =>
  raw
    .replace(/[\p{C}<>]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NAME);

export const cleanCode = (raw: string): string => raw.toUpperCase().replace(/[^A-Z0-9]/g, '');

const str = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;

/** Parses untrusted text into a message, or null. */
export function parseClientMessage(text: string): ClientMessage | null {
  let m: Record<string, unknown>;
  try {
    m = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!m || typeof m !== 'object') return null;
  switch (m.t) {
    case 'create':
      if (!str(m.name, 100) || !['ivory', 'ebony', 'random'].includes(m.seat as string)) return null;
      return { t: 'create', name: cleanName(m.name), seat: m.seat as SeatChoice };
    case 'join':
      if (!str(m.name, 100) || !str(m.code, 20)) return null;
      return { t: 'join', code: cleanCode(m.code), name: cleanName(m.name) };
    case 'rejoin':
      if (!str(m.code, 20) || !str(m.token, 80)) return null;
      return { t: 'rejoin', code: cleanCode(m.code), token: m.token };
    case 'move': {
      const p = m.path;
      if (!Number.isInteger(m.ply) || !Array.isArray(p) || p.length < 2 || p.length > 31) return null;
      if (!p.every((s) => Number.isInteger(s) && s >= 0 && s < 144)) return null;
      return { t: 'move', ply: m.ply as number, path: p as number[] };
    }
    case 'resign':
    case 'rematch':
    case 'leave':
    case 'ping':
      return { t: m.t };
    default:
      return null;
  }
}
