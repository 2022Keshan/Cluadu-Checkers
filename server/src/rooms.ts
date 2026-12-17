import { randomInt, randomUUID } from 'node:crypto';
import { createEngine, opponentOf, type Color, type GameState } from '../../src/core';
import {
  CODE_ALPHABET,
  CODE_LENGTH,
  type ClientMessage,
  type ErrorCode,
  type RoomResult,
  type RoomView,
  type SeatView,
  type ServerMessage,
} from '../../src/online/protocol';

/** One connected phone. The transport (index.ts) supplies `send`. */
export interface Client {
  send(msg: ServerMessage): void;
}

interface Seat {
  readonly token: string;
  readonly name: string;
  client: Client | null;
  /** When the connection dropped, or null while connected. */
  goneAt: number | null;
  left: boolean;
}

interface Room {
  readonly code: string;
  gameNo: number;
  seats: Record<Color, Seat | null>;
  game: GameState;
  result: RoomResult | null;
  rematch: Set<Color>;
}

export const ABANDON_MS = 3 * 60_000;
export const WAITING_MS = 10 * 60_000;
export const EMPTY_MS = 30 * 60_000;
const COLORS: readonly Color[] = ['ivory', 'ebony'];

/**
 * All online games, in memory. Every move is checked by the same rules engine the app uses,
 * so a modified app cannot play an illegal move or play for the other side.
 */
export class Rooms {
  private readonly engine = createEngine();
  private readonly rooms = new Map<string, Room>();
  private readonly where = new Map<Client, { room: Room; token: string }>();

  constructor(
    private readonly now: () => number = Date.now,
    private readonly maxRooms = 2000,
  ) {}

  get size(): number {
    return this.rooms.size;
  }

  handle(client: Client, msg: ClientMessage): void {
    switch (msg.t) {
      case 'ping':
        return client.send({ t: 'pong' });
      case 'create':
        return this.create(client, msg.name, msg.seat);
      case 'join':
        return this.join(client, msg.code, msg.name);
      case 'rejoin':
        return this.rejoin(client, msg.code, msg.token);
    }
    const here = this.where.get(client);
    const color = here && this.colorOf(here.room, here.token);
    if (!here || !color) return this.fail(client, 'NO_ROOM', 'You are not in a game.');
    const room = here.room;
    if (msg.t === 'move') this.move(client, room, color, msg.ply, msg.path);
    else if (msg.t === 'resign') this.resign(room, color);
    else if (msg.t === 'rematch') this.askRematch(room, color);
    else this.leave(client, room, color);
  }

  /** The connection dropped. The seat is kept so the player can come back. */
  disconnect(client: Client): void {
    const here = this.where.get(client);
    this.where.delete(client);
    if (!here) return;
    const color = this.colorOf(here.room, here.token);
    const seat = color && here.room.seats[color];
    if (!seat || seat.client !== client) return; // already replaced by a newer connection
    seat.client = null;
    seat.goneAt = this.now();
    this.broadcast(here.room);
  }

  /** Call regularly: ends abandoned games and removes dead rooms. */
  sweep(): void {
    const t = this.now();
    for (const room of [...this.rooms.values()]) {
      const seats = COLORS.map((c) => room.seats[c]).filter((s): s is Seat => s !== null);
      const gone = (s: Seat, ms: number) => s.goneAt !== null && t - s.goneAt >= ms;
      const limit = this.phase(room) === 'waiting' ? WAITING_MS : EMPTY_MS;
      if (seats.every((s) => gone(s, limit))) {
        this.rooms.delete(room.code);
        continue;
      }
      if (this.phase(room) !== 'playing') continue;
      for (const c of COLORS) {
        if (gone(room.seats[c]!, ABANDON_MS) && room.seats[opponentOf(c)]!.client) {
          room.result = { winner: opponentOf(c), reason: 'abandoned' };
          this.broadcast(room);
          break;
        }
      }
    }
  }

  private fail(client: Client, code: ErrorCode, message: string): void {
    client.send({ t: 'error', code, message });
  }

  private colorOf(room: Room, token: string): Color | null {
    return COLORS.find((c) => room.seats[c]?.token === token) ?? null;
  }

  private phase(room: Room): RoomView['phase'] {
    if (room.result) return 'over';
    return room.seats.ivory && room.seats.ebony ? 'playing' : 'waiting';
  }

  private newCode(): string {
    for (;;) {
      let code = '';
      for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
      if (!this.rooms.has(code)) return code;
    }
  }

  private sit(client: Client, room: Room, color: Color, name: string): void {
    const token = randomUUID();
    room.seats[color] = { token, name, client, goneAt: null, left: false };
    this.where.set(client, { room, token });
    client.send({ t: 'joined', code: room.code, token });
    this.broadcast(room);
  }

  /** A phone can only be in one game; starting another one leaves the first. */
  private vacate(client: Client): void {
    const here = this.where.get(client);
    const color = here && this.colorOf(here.room, here.token);
    if (here && color) this.leave(client, here.room, color);
  }

  private create(client: Client, name: string, seat: Color | 'random'): void {
    this.vacate(client);
    if (this.rooms.size >= this.maxRooms) return this.fail(client, 'BUSY', 'The server is full. Try again soon.');
    const color = seat === 'random' ? COLORS[randomInt(2)] : seat;
    const room: Room = {
      code: this.newCode(),
      gameNo: 1,
      seats: { ivory: null, ebony: null },
      game: this.engine.createInitialState(),
      result: null,
      rematch: new Set(),
    };
    this.rooms.set(room.code, room);
    this.sit(client, room, color, name || 'Player 1');
  }

  private join(client: Client, code: string, name: string): void {
    const room = this.rooms.get(code);
    if (!room) return this.fail(client, 'NO_ROOM', 'No game with that code. Check it and try again.');
    if (this.where.get(client)?.room === room) return this.fail(client, 'ROOM_FULL', 'You are already in this game.');
    const free = COLORS.find((c) => room.seats[c] === null);
    if (!free || this.phase(room) !== 'waiting') return this.fail(client, 'ROOM_FULL', 'That game already has 2 players.');
    this.vacate(client);
    this.sit(client, room, free, name || 'Player 2');
  }

  private rejoin(client: Client, code: string, token: string): void {
    const room = this.rooms.get(code);
    const color = room && this.colorOf(room, token);
    const seat = room && color && room.seats[color];
    if (!room || !seat || seat.left) return this.fail(client, 'NO_ROOM', 'That game has ended.');
    if (seat.client && seat.client !== client) this.where.delete(seat.client);
    seat.client = client;
    seat.goneAt = null;
    this.where.set(client, { room, token });
    client.send({ t: 'joined', code, token });
    this.broadcast(room);
  }

  private move(client: Client, room: Room, color: Color, ply: number, path: readonly number[]): void {
    const refuse = (message: string) => {
      this.fail(client, 'ILLEGAL', message);
      this.sendRoom(room, color); // puts the sender back on the real position
    };
    if (this.phase(room) !== 'playing') return refuse('The game is not running.');
    if (room.game.turn !== color || room.game.ply !== ply) return refuse('It is not your turn.');
    const legal = this.engine.chainOptions(room.game, path).complete;
    if (!legal) return refuse('That move is not allowed.');
    room.game = this.engine.applyMove(room.game, legal);
    const st = this.engine.statusOf(room.game);
    if (st.kind === 'win') room.result = { winner: st.winner, reason: st.reason };
    else if (st.kind === 'draw') room.result = { winner: null, reason: st.reason };
    this.broadcast(room);
  }

  private resign(room: Room, color: Color): void {
    if (this.phase(room) !== 'playing') return;
    room.result = { winner: opponentOf(color), reason: 'resigned' };
    this.broadcast(room);
  }

  private askRematch(room: Room, color: Color): void {
    if (this.phase(room) !== 'over' || COLORS.some((c) => !room.seats[c] || room.seats[c]!.left)) return;
    room.rematch.add(color);
    if (room.rematch.size === 2) {
      room.seats = { ivory: room.seats.ebony, ebony: room.seats.ivory };
      room.game = this.engine.createInitialState();
      room.result = null;
      room.rematch = new Set();
      room.gameNo++;
    }
    this.broadcast(room);
  }

  private leave(client: Client, room: Room, color: Color): void {
    const phase = this.phase(room);
    if (phase === 'playing') room.result = { winner: opponentOf(color), reason: 'resigned' };
    const seat = room.seats[color]!;
    seat.client = null;
    seat.goneAt = this.now();
    seat.left = true;
    this.where.delete(client);
    const other = room.seats[opponentOf(color)];
    if (phase === 'waiting' || !other || other.left) this.rooms.delete(room.code);
    else this.broadcast(room);
  }

  private viewFor(room: Room, you: Color, game: string): RoomView {
    const seat = (c: Color): SeatView | null => {
      const s = room.seats[c];
      return s && { name: s.name, connected: s.client !== null };
    };
    return {
      code: room.code,
      gameNo: room.gameNo,
      you,
      phase: this.phase(room),
      players: { ivory: seat('ivory'), ebony: seat('ebony') },
      game,
      result: room.result,
      rematch: [...room.rematch],
    };
  }

  private sendRoom(room: Room, color: Color, game = this.engine.serialize(room.game)): void {
    room.seats[color]?.client?.send({ t: 'room', room: this.viewFor(room, color, game) });
  }

  private broadcast(room: Room): void {
    const game = this.engine.serialize(room.game);
    for (const c of COLORS) this.sendRoom(room, c, game);
  }
}
