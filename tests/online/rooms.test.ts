import { beforeEach, describe, expect, it } from 'vitest';
import { createEngine, type Color } from '../../src/core';
import { parseClientMessage, type ClientMessage, type RoomView, type ServerMessage } from '../../src/online/protocol';
import { ABANDON_MS, EMPTY_MS, Rooms, WAITING_MS } from '../../server/src/rooms';

const engine = createEngine();

class Phone {
  inbox: ServerMessage[] = [];
  constructor(private rooms: Rooms) {}
  send(m: ServerMessage) {
    this.inbox.push(m);
  }
  do(m: ClientMessage) {
    this.rooms.handle(this, m);
    return this;
  }
  get room(): RoomView {
    const all = this.inbox.filter((m) => m.t === 'room');
    return (all[all.length - 1] as { room: RoomView }).room;
  }
  get joined() {
    return this.inbox.findLast((m) => m.t === 'joined') as { code: string; token: string };
  }
  get error() {
    return this.inbox.findLast((m) => m.t === 'error') as { code: string } | undefined;
  }
  get state() {
    const r = engine.deserialize(this.room.game);
    if (!r.ok) throw new Error(r.error);
    return r.state;
  }
}

let clock = 0;
let rooms: Rooms;
let a: Phone;
let b: Phone;
const start = (seat: Color = 'ivory') => {
  a.do({ t: 'create', name: 'Asha', seat });
  b.do({ t: 'join', code: a.joined.code, name: 'Ravi' });
};
beforeEach(() => {
  clock = 1000;
  rooms = new Rooms(() => clock);
  a = new Phone(rooms);
  b = new Phone(rooms);
});

describe('online rooms', () => {
  it('create, join and play; both phones always hold the same game', () => {
    start();
    expect(a.room.phase).toBe('playing');
    expect([a.room.you, b.room.you]).toEqual(['ivory', 'ebony']);
    for (let i = 0; i < 12; i++) {
      const p = i % 2 ? b : a;
      p.do({ t: 'move', ply: i, path: [...engine.legalMoves(p.state)[0].path] });
      expect(a.room.game).toBe(b.room.game);
      expect(a.state.ply).toBe(i + 1);
    }
  });

  it('refuses moves out of turn, illegal moves, stale moves and partial chains', () => {
    start();
    const before = a.room.game;
    b.do({ t: 'move', ply: 0, path: [...engine.legalMoves(a.state)[0].path] });
    expect(b.error?.code).toBe('ILLEGAL');
    a.do({ t: 'move', ply: 0, path: [0, 1] });
    a.do({ t: 'move', ply: 5, path: [...engine.legalMoves(a.state)[0].path] });
    expect(a.inbox.filter((m) => m.t === 'error')).toHaveLength(2);
    expect(a.room.game).toBe(before);
  });

  it('a third phone cannot join, and cannot act', () => {
    start();
    const c = new Phone(rooms);
    c.do({ t: 'join', code: a.joined.code, name: 'X' });
    expect(c.error?.code).toBe('ROOM_FULL');
    c.do({ t: 'resign' });
    expect(a.room.phase).toBe('playing');
    c.do({ t: 'rejoin', code: a.joined.code, token: 'guess' });
    expect(c.error?.code).toBe('NO_ROOM');
    c.do({ t: 'join', code: 'ZZZZZ', name: 'X' });
    expect(c.error?.code).toBe('NO_ROOM');
  });

  it('never sends a token to the other player', () => {
    start();
    expect(JSON.stringify(b.inbox)).not.toContain(a.joined.token);
  });

  it('reconnects with the token and keeps the position', () => {
    start();
    a.do({ t: 'move', ply: 0, path: [...engine.legalMoves(a.state)[0].path] });
    rooms.disconnect(a);
    expect(b.room.players.ivory?.connected).toBe(false);
    const a2 = new Phone(rooms);
    a2.do({ t: 'rejoin', code: a.joined.code, token: a.joined.token });
    expect(a2.room.game).toBe(b.room.game);
    expect(b.room.players.ivory?.connected).toBe(true);
  });

  it('a late close of the old connection does not drop the new one', () => {
    start();
    const a2 = new Phone(rooms);
    a2.do({ t: 'rejoin', code: a.joined.code, token: a.joined.token });
    rooms.disconnect(a);
    expect(b.room.players.ivory?.connected).toBe(true);
  });

  it('resign, then rematch with seats swapped', () => {
    start();
    a.do({ t: 'resign' });
    expect(b.room.result).toEqual({ winner: 'ebony', reason: 'resigned' });
    a.do({ t: 'rematch' });
    expect(b.room.rematch).toEqual(['ivory']);
    b.do({ t: 'rematch' });
    expect([a.room.you, b.room.you]).toEqual(['ebony', 'ivory']);
    expect([a.room.phase, a.room.gameNo, a.state.ply]).toEqual(['playing', 2, 0]);
  });

  it('abandoned game goes to the player who stayed', () => {
    start();
    rooms.disconnect(b);
    clock += ABANDON_MS - 1;
    rooms.sweep();
    expect(a.room.phase).toBe('playing');
    clock += 1;
    rooms.sweep();
    expect(a.room.result).toEqual({ winner: 'ivory', reason: 'abandoned' });
  });

  it('leaving ends the game and empty rooms are removed', () => {
    start();
    b.do({ t: 'leave' });
    expect(a.room.result?.winner).toBe('ivory');
    a.do({ t: 'rematch' });
    expect(a.room.phase).toBe('over');
    a.do({ t: 'leave' });
    expect(rooms.size).toBe(0);
    a.do({ t: 'create', name: '', seat: 'random' });
    rooms.disconnect(a);
    clock += WAITING_MS;
    rooms.sweep();
    expect(rooms.size).toBe(0);
    start();
    rooms.disconnect(a);
    rooms.disconnect(b);
    clock += EMPTY_MS;
    rooms.sweep();
    expect(rooms.size).toBe(0);
  });

  it('plays a full game to a result', () => {
    start();
    for (let i = 0; a.room.phase === 'playing'; i++) {
      const p = a.state.turn === 'ivory' ? a : b;
      const ms = engine.legalMoves(p.state);
      p.do({ t: 'move', ply: i, path: [...ms[(i * 7) % ms.length].path] });
    }
    expect(a.room.result).not.toBeNull();
    expect(a.room.result).toEqual(b.room.result);
  });

  it('rejects malformed messages', () => {
    for (const bad of ['', 'x', 'null', '[]', '{"t":"move","ply":0,"path":[1]}', '{"t":"move","ply":0,"path":[1,999]}', '{"t":"create","name":5,"seat":"ivory"}', '{"t":"nope"}']) {
      expect(parseClientMessage(bad)).toBeNull();
    }
    expect(parseClientMessage('{"t":"join","code":" ab-c2d ","name":"  <b>Hi</b>\\u0000  "}')).toEqual({ t: 'join', code: 'ABC2D', name: 'bHi/b' });
  });
});
