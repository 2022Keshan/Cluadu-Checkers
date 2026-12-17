/**
 * Browser run for "Play the Bot" and "Play Online" (two separate phones, real game server).
 *   npm run export:web ; npx serve -s dist -l 5470 ; node server/dist/server.mjs
 *   node e2e/modes.mjs [baseUrl]
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? '/Users/animus/reels/node_modules/playwright');
const here = dirname(fileURLToPath(import.meta.url));
const BASE = process.argv[2] ?? 'http://localhost:5470';
const OUT = join(here, '..', 'docs', 'screenshots');
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`);
};
const startServer = async () => {
  const p = spawn('node', [join(here, '..', 'server', 'dist', 'server.mjs')], { stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((r) => p.stdout.once('data', r));
  return p;
};
let server = await startServer();
const browser = await chromium.launch();
const errors = [];
const phone = async () => {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  const tid = (id) => page.locator(`[data-testid="${id}"]:visible`);
  return {
    ctx,
    page,
    tid,
    tap: (id) => tid(id).first().click(),
    text: async (id) => (await tid(id).first().textContent())?.trim() ?? '',
    shot: (n) => page.screenshot({ path: join(OUT, n) }),
    until: (id, want, ms = 8000) =>
      page
        .waitForFunction(
          ([i, w]) =>
            [...document.querySelectorAll(`[data-testid="${i}"]`)].some((e) => e.offsetParent && e.textContent.includes(w)),
          [id, want],
          { timeout: ms },
        )
        .then(() => true, () => false),
  };
};
const move = async (p, ...path) => {
  for (const s of path) {
    await p.tap(`square-${s}`);
    await p.page.waitForTimeout(330);
  }
};

// ---- Bot
const a = await phone();
await a.page.goto(BASE);
await a.tid('menu-bot').waitFor();
await a.page.waitForTimeout(400);
await a.shot('18-menu-modes.png');
await a.tap('menu-bot');
await a.tid('begin-bot').waitFor();
await a.tap('level-hard');
await a.page.waitForTimeout(300);
await a.shot('19-bot-setup.png');
await a.tap('begin-bot');
await a.tid('square-b5').waitFor();
check('bot: undo is off before the first move', await a.tid('btn-undo').isDisabled());
await move(a, 'f5', 'g6');
check('bot: shows it is thinking', await a.until('status-sub', 'Bot is thinking', 1500));
await a.tap('square-a8');
check('bot: board is locked on its turn', (await a.text('notice')) === 'Wait for your turn');
check('bot: replies', await a.until('status-text', "Ivory's turn"));
await a.page.waitForTimeout(300);
await a.shot('20-bot-game.png');
await a.page.reload();
await a.tid('square-b5').waitFor();
check('bot: mode survives closing the app', (await a.text('card-ebony')).includes('Bot (Hard)'));
await a.page.waitForTimeout(400);
await a.tap('btn-undo');
await a.page.waitForTimeout(700);
check('bot: undo takes back both moves', (await a.text('status-text')) === "Ivory's turn" && (await a.tid('btn-undo').isDisabled()));

await a.page.goto(BASE + '/bot');
await a.tap('side-ebony');
await a.tap('level-easy');
await a.tap('begin-bot');
check('bot: moves first when I play Ebony', await a.until('status-text', "Ebony's turn"));
const y = async (id) => (await a.tid(id).first().boundingBox()).y;
check('bot: my Ebony pieces are at the bottom', (await y('square-a12')) > (await y('square-b1')));
await a.page.waitForTimeout(300);
await a.shot('21-bot-ebony.png');

// ---- Online
const b = await phone();
for (const p of [a, b]) await p.page.goto(BASE + '/online');
await a.tid('online-create').waitFor();
await a.tid('online-name').fill('Asha');
await a.tap('seat-ivory');
await a.page.waitForTimeout(200);
await a.shot('22-online-lobby.png');
await b.tid('online-name').fill('Ravi');
await b.tid('online-code').fill('ZZZZZ');
await b.tap('online-join');
check('online: wrong code explained', await b.until('online-error', 'No game with that code'));
await a.tap('online-create');
await a.tid('room-code').waitFor();
const code = await a.text('room-code');
await a.shot('23-online-code.png');
await b.tid('online-code').fill(code.toLowerCase());
await b.tap('online-join');
check('online: both phones start', (await a.until('status-sub', 'Your move')) && (await b.until('status-sub', 'Asha is thinking')));
check('online: names on both phones', (await a.text('card-ebony')).includes('Ravi') && (await b.text('card-ivory')).includes('Asha'));
await move(a, 'f5', 'g6');
check('online: move arrives', await b.until('status-sub', 'Your move'));
await move(b, 'e8', 'f7');
check('online: capture required on the other phone', await a.until('status-sub', 'Capture required'));
await move(a, 'g6');
await a.tap('square-e8');
await a.page.waitForTimeout(900);
const moved = (await a.text('count-ebony')).startsWith('29');
check('online: capture counted on both phones', moved && (await b.until('count-ebony', '29 pieces')), await a.text('count-ebony'));
await b.page.waitForTimeout(500);
await b.shot('24-online-game.png');

// close one phone's app and come back
await b.page.goto('about:blank');
check('online: shows the friend went offline', await a.until('card-ebony', 'offline'));
await b.page.goto(BASE + '/online');
check('online: seat taken back after reopening', (await b.until('count-ebony', '29 pieces')) && (await a.until('status-sub', 'Ravi is thinking')));

// internet drops on one phone
await b.ctx.setOffline(true);
await b.page.evaluate(() => {});
await b.ctx.setOffline(false);

// result and rematch
await b.tap('btn-resign');
await b.tap('confirm-resign');
check('online: resign reaches both', (await a.until('status-text', 'You win')) && (await b.until('status-text', 'Asha wins')));
await a.page.waitForTimeout(400);
await a.shot('25-online-result.png');
await a.tap('online-rematch');
await b.page.waitForTimeout(400);
await b.tap('online-rematch');
check('online: rematch swaps sides', (await b.until('card-ivory', 'Ravi')) && (await a.until('card-ebony', 'Asha')));
await move(b, 'b5', 'c6');
check('online: rematch is playable', await a.until('status-sub', 'Your move'));

// server restart: the game is gone and both phones say so instead of hanging
server.kill();
check('online: says it is reconnecting', await a.until('status-text', 'Reconnecting'));
server = await startServer();
check('online: ended game is explained', await a.until('online-error', 'That game has ended', 15000));

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
server.kill();
console.log(failed ? `\n${failed} FAILED` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
