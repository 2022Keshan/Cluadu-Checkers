import { createServer } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { parseClientMessage } from '../../src/online/protocol';
import { Rooms, type Client } from './rooms';

const PORT = Number(process.env.PORT ?? 5480);
const MAX_CONNECTIONS = 4000;
const MESSAGES_PER_10S = 60;
const LOOKUPS_PER_10S = 8; // create / join / rejoin: stops code guessing

const rooms = new Rooms();
const http = createServer((req, res) => {
  const ok = req.url === '/health';
  res.writeHead(ok ? 200 : 404, { 'content-type': 'application/json' });
  res.end(JSON.stringify(ok ? { ok: true, rooms: rooms.size } : { ok: false }));
});
const wss = new WebSocketServer({ server: http, maxPayload: 2048 });
const alive = new WeakMap<WebSocket, boolean>();

wss.on('connection', (ws) => {
  if (wss.clients.size > MAX_CONNECTIONS) return ws.close(1013, 'busy');
  alive.set(ws, true);
  const client: Client = {
    send: (msg) => {
      if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
    },
  };
  let windowStart = Date.now();
  let count = 0;
  let lookups = 0;
  ws.on('pong', () => alive.set(ws, true));
  ws.on('error', () => ws.terminate());
  ws.on('close', () => rooms.disconnect(client));
  ws.on('message', (data) => {
    const t = Date.now();
    if (t - windowStart > 10_000) {
      windowStart = t;
      count = 0;
      lookups = 0;
    }
    if (++count > MESSAGES_PER_10S) return ws.close(1008, 'too many messages');
    const msg = parseClientMessage(data.toString());
    if (!msg) return client.send({ t: 'error', code: 'BAD_MESSAGE', message: 'Message not understood.' });
    if ((msg.t === 'create' || msg.t === 'join' || msg.t === 'rejoin') && ++lookups > LOOKUPS_PER_10S) {
      return client.send({ t: 'error', code: 'BUSY', message: 'Too many tries. Wait a few seconds.' });
    }
    rooms.handle(client, msg);
  });
});

setInterval(() => {
  for (const ws of wss.clients) {
    if (!alive.get(ws)) {
      ws.terminate();
      continue;
    }
    alive.set(ws, false);
    ws.ping();
  }
}, 20_000);
setInterval(() => rooms.sweep(), 10_000);

http.listen(PORT, () => console.log(`Sri Lanka Checkers online server on port ${PORT}`));
