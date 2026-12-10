/**
 * M7 browser run: plays a scripted game through the real UI (web export) with Playwright,
 * checks the UI state as it goes and saves phone-size screenshots (412 x 915).
 *
 *   npm run export:web && npx serve -s dist -l 5470   (in another terminal)
 *   node e2e/play.mjs [baseUrl]
 *
 * PLAYWRIGHT_PATH may point at a playwright package (defaults to a local install).
 */
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? '/Users/animus/reels/node_modules/playwright');

const here = dirname(fileURLToPath(import.meta.url));
const BASE = process.argv[2] ?? 'http://localhost:5470';
const OUT = join(here, '..', 'docs', 'screenshots');
mkdirSync(OUT, { recursive: true });
const script = JSON.parse(readFileSync(join(here, 'scripted-game.json'), 'utf8'));

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`);
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

const tid = (id) => page.locator(`[data-testid="${id}"]`);
const shot = (name) => page.screenshot({ path: join(OUT, name) });
const text = async (id) => (await tid(id).first().textContent())?.trim() ?? '';
const wait = (ms) => page.waitForTimeout(ms);

// 1. Main menu
await page.goto(BASE);
await tid('menu-play').waitFor();
await wait(400);
await shot('01-menu.png');
check(
  'menu shows Play Game, Rules, Settings, About',
  (await tid('menu-rules').count()) === 1 &&
    (await tid('menu-settings').count()) === 1 &&
    (await tid('menu-about').count()) === 1,
);

// 2. New game
await tid('menu-play').click();
await tid('begin-game').waitFor();
await wait(300);
await shot('02-new-game.png');
await tid('begin-game').click();
await tid('square-b5').waitFor();
await wait(400);
await shot('03-gameplay-start.png');
check('starts with Ivory to move', (await text('status-text')) === "Ivory's turn", await text('status-text'));
check(
  '30 pieces each',
  (await text('count-ivory')).startsWith('30 pieces') && (await text('count-ebony')).startsWith('30 pieces'),
);

// Opponent piece cannot be selected
await tid('square-a8').click();
await wait(150);
check('tapping an Ebony piece on Ivory turn shows a notice', (await tid('notice').count()) === 1);

// Selection shows legal dots
await tid('square-b5').click();
await wait(250);
await shot('04-selected-legal-moves.png');

// 3. Play the scripted game
let chainShot = false;
let kingShot = false;
let kingBoardShot = false;
for (let i = 0; i < script.moves.length; i++) {
  const path = script.moves[i];
  const isCapture = script.keys[i].includes('x');
  if (!(i === 0 && path[0] === 'b5')) await tid(`square-${path[0]}`).click();
  await wait(60);
  for (let j = 1; j < path.length; j++) {
    await tid(`square-${path[j]}`).click();
    await wait(isCapture ? 520 : 380);
    if (!chainShot && path.length >= 3 && j === 1) {
      const sub = await text('status-sub');
      check('mid-chain shows "Continue capturing"', sub === 'Continue capturing', sub);
      await shot('05-capture-chain.png');
      chainShot = true;
    }
  }
  if (!kingShot && (await tid('notice').count()) > 0 && (await text('notice')) === 'King promoted') {
    await shot('06-king-promoted.png');
    check('promotion shows "King promoted"', true);
    kingShot = true;
  } else if (kingShot && !kingBoardShot && i > 0) {
    const counts = (await text('count-ivory')) + (await text('count-ebony'));
    if (/[1-9] kings?/.test(counts.replace(/0 kings/g, ''))) {
      await shot('07-king-on-board.png');
      kingBoardShot = true;
    }
  }
  if (i < script.moves.length - 1) {
    const st = await text('status-text');
    const expected = i % 2 === 0 ? "Ebony's turn" : "Ivory's turn";
    if (st !== expected) {
      check(`turn after move ${i + 1} (${script.keys[i]})`, false, `got "${st}"`);
      break;
    }
    if (i === 5) {
      // capture required indicator check, opportunistic
    }
  }
}
await wait(600);
const finalStatus = await text('status-text');
check(`scripted game ends: ${script.result}`, finalStatus === 'Ivory wins', finalStatus);
await shot('08-result-win.png');

// 4. Undo from the result, then replay the last move
await tid('result-undo').click();
await wait(400);
check(
  'undo after game over returns to Ivory to move',
  (await text('status-text')) === "Ivory's turn",
  await text('status-text'),
);
const last = script.moves[script.moves.length - 1];
for (const s of last) {
  await tid(`square-${s}`).click();
  await wait(500);
}
check('replaying the last move wins again', (await text('status-text')) === 'Ivory wins');
await tid('result-view').click();
await wait(300);
await shot('09-final-board.png');

// 5. Restart with confirmation
await tid('btn-restart').click();
await wait(300);
await shot('10-restart-confirm.png');
await tid('confirm-restart').click();
await wait(400);
check(
  'restart: Ivory to move, 30 each',
  (await text('status-text')) === "Ivory's turn" && (await text('count-ebony')).startsWith('30 pieces'),
);

// Capture required indicator
for (const [a, b] of [
  ['f5', 'g6'],
  ['e8', 'f7'],
]) {
  await tid(`square-${a}`).click();
  await wait(80);
  await tid(`square-${b}`).click();
  await wait(420);
}
check(
  'compulsory capture shows "Capture required"',
  (await text('status-sub')) === 'Capture required',
  await text('status-sub'),
);
await tid('square-b5').click();
await wait(150);
check('tapping a non-capturing piece flashes "Capture required"', (await text('notice')) === 'Capture required');
await shot('11-capture-required.png');

// 6. Rules screen
await tid('btn-rules').click();
await page.getByText('1. The board and setup').waitFor();
await wait(500);
await shot('12-rules-top.png');
const scroller = page.getByText('5. Capture chains').first();
await scroller.scrollIntoViewIfNeeded();
await wait(300);
await shot('13-rules-chains.png');
await page.getByText('6. Kings (flying kings)').first().scrollIntoViewIfNeeded();
await wait(300);
await shot('14-rules-kings.png');
await tid('back').first().click();
await wait(300);

// 7. Settings and About
await page.goto(BASE);
await tid('menu-settings').waitFor();
await tid('menu-settings').click();
await wait(500);
await shot('15-settings.png');
await page.goto(BASE + '/about');
await wait(500);
await shot('16-about.png');

// 8. Kings-only draw scenario (saved game injected through the engine's own save format)
await page.evaluate((save) => {
  localStorage.setItem('slc.currentGame.v1', JSON.stringify({ game: save, players: { ivory: 'Asha', ebony: 'Ravi' } }));
}, script.drawSave);
await page.goto(BASE + '/game');
await tid('square-a2').waitFor();
await wait(600);
await tid(`square-${script.drawMove[0]}`).click();
await wait(100);
await tid(`square-${script.drawMove[1]}`).click();
await wait(900);
check('kings-only draw detected', (await text('status-text')) === 'Draw', await text('status-text'));
await shot('17-result-draw.png');

// Corrupted save is rejected safely: app starts a fresh game instead of crashing
await page.evaluate(() =>
  localStorage.setItem('slc.currentGame.v1', '{"game":"{\\"format\\":\\"sri-lanka-checkers\\",\\"moves\\":[1]}"}'),
);
await page.goto(BASE + '/game');
await tid('square-b5').waitFor();
await wait(500);
check('corrupted save ignored, fresh game shown', (await text('count-ivory')).startsWith('30 pieces'));

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed. Screenshots: ${OUT}`);
process.exit(failed.length ? 1 : 0);
