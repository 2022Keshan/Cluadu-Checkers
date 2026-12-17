import type { ClientMessage, ServerMessage } from './protocol';

export type LinkStatus = 'off' | 'connecting' | 'open' | 'retrying';

export interface Session {
  code: string;
  token: string;
}

interface Handlers {
  onStatus: (s: LinkStatus) => void;
  onMessage: (m: ServerMessage) => void;
  /** The first connection failed, so there is no game to go back to. */
  onUnreachable: () => void;
}

const RETRY_MS = [500, 1000, 2000, 4000, 8000];
const CONNECT_TIMEOUT_MS = 10_000;
const PING_MS = 15_000;
const SILENCE_MS = 40_000;

/** One connection to the game server. Once seated, it reconnects by itself and takes the seat back. */
export class OnlineLink {
  private ws: WebSocket | null = null;
  private session: Session | null = null;
  private tries = 0;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private pinger: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly url: string,
    private readonly on: Handlers,
  ) {}

  start(first: ClientMessage): void {
    this.stop();
    this.open(first, 'connecting');
  }

  resume(session: Session): void {
    this.stop();
    this.session = session;
    this.open({ t: 'rejoin', ...session }, 'retrying');
  }

  send(msg: ClientMessage): boolean {
    if (this.ws?.readyState !== 1) return false;
    this.ws.send(JSON.stringify(msg));
    return true;
  }

  stop(): void {
    this.session = null;
    this.tries = 0;
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
    this.drop();
    this.on.onStatus('off');
  }

  /** Closes the socket without reacting to its events any more. */
  private drop(): void {
    if (this.pinger) clearInterval(this.pinger);
    this.pinger = null;
    const ws = this.ws;
    this.ws = null;
    if (!ws) return;
    ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null;
    ws.close();
  }

  private open(first: ClientMessage, status: LinkStatus): void {
    this.on.onStatus(status);
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.url);
    } catch {
      return this.lost();
    }
    this.ws = ws;
    let heard = Date.now();
    const timeout = setTimeout(() => this.lost(), CONNECT_TIMEOUT_MS);
    ws.onopen = () => {
      clearTimeout(timeout);
      heard = Date.now();
      ws.send(JSON.stringify(first));
      this.on.onStatus('open');
      this.pinger = setInterval(() => {
        if (Date.now() - heard > SILENCE_MS) this.lost();
        else this.send({ t: 'ping' });
      }, PING_MS);
    };
    ws.onmessage = (e) => {
      heard = Date.now();
      const msg = JSON.parse(String(e.data)) as ServerMessage;
      if (msg.t === 'joined') {
        this.session = { code: msg.code, token: msg.token };
        this.tries = 0;
      }
      this.on.onMessage(msg);
    };
    ws.onerror = () => {};
    ws.onclose = () => {
      clearTimeout(timeout);
      this.lost();
    };
  }

  private lost(): void {
    this.drop();
    if (!this.session) {
      this.on.onStatus('off');
      this.on.onUnreachable();
      return;
    }
    this.on.onStatus('retrying');
    const wait = RETRY_MS[Math.min(this.tries++, RETRY_MS.length - 1)];
    if (this.retry) clearTimeout(this.retry);
    this.retry = setTimeout(() => this.session && this.open({ t: 'rejoin', ...this.session }, 'retrying'), wait);
  }
}
