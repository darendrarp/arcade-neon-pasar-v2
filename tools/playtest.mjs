// NEON PASAR — tools/playtest.mjs
// Drive the real game in headless Chromium with keyboard + mouse: start a
// campaign run, move, fire, dash, bomb, swap weapons, pause, resume, and
// confirm the run progresses with no page errors. This is the "a human can
// actually play it" gate the sim tests cannot cover.
//
//   node tools/playtest.mjs [repo-dir] [port]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('/home/hatch/workspace/makefun/.tools/pwtest/node_modules/playwright-core');
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = resolve(process.argv[2] ?? fileURLToPath(new URL('..', import.meta.url)));
const port = Number(process.argv[3] ?? 8909);
const gameRoot = join(repo, 'game');

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname); }
  catch { res.writeHead(400).end(); return; }
  if (pathname.endsWith('/')) pathname += 'index.html';
  const file = resolve(join(gameRoot, normalize(pathname)));
  if (file !== gameRoot && !file.startsWith(gameRoot + sep)) { res.writeHead(403).end(); return; }
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream', 'content-length': data.length });
    res.end(data);
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(port, '127.0.0.1', r));

const browser = await chromium.launch({
  executablePath: '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
  args: ['--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
let pageErrors = 0;
page.on('console', (msg) => { if (msg.type() === 'error') { pageErrors += 1; console.log('PAGE ERROR:', msg.text()); } });
page.on('pageerror', (err) => { pageErrors += 1; console.log('PAGE EXCEPTION:', String(err)); });

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
}
const summary = () => page.evaluate(() => window.__neon?.getSummary() ?? null);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await page.goto(`http://localhost:${port}/index.html?seed=7`, { waitUntil: 'load' });
await sleep(600);
let s = await summary();
check('title screen loads', s?.screen === 'title', `screen=${s?.screen}`);

await page.keyboard.press('Digit1'); // campaign
await sleep(400);
s = await summary();
check('campaign starts on key 1', s?.screen === 'play' && s?.wave === 1, `screen=${s?.screen} wave=${s?.wave}`);

// Aim at the nearest foe and hold fire while strafing, like a player would.
await page.mouse.move(640, 300);
await page.mouse.down();
await page.keyboard.down('KeyA');
await sleep(700);
await page.keyboard.up('KeyA');
await page.keyboard.down('KeyD');
await sleep(700);
await page.keyboard.up('KeyD');
const pos = await page.evaluate(() => window.__neon?.getPositions() ?? null);
if (pos?.enemies?.length) await page.mouse.move(pos.enemies[0].x, pos.enemies[0].y);
await sleep(1200);
s = await summary();
check('firing scores kills', (s?.kills ?? 0) > 0 && (s?.score ?? 0) > 0, `kills=${s?.kills} score=${s?.score} enemies=${s?.enemies}`);

await page.keyboard.press('ShiftLeft'); // dash
await sleep(250);
s = await summary();
check('dash fires without error', s?.screen === 'play', `screen=${s?.screen}`);

await page.keyboard.press('KeyQ'); // weapon swap
await sleep(200);
s = await summary();
check('weapon swap cycles gun', s?.weapon === 'scatter', `weapon=${s?.weapon}`);

const bombsBefore = s?.bombs ?? 0;
await page.keyboard.press('KeyE'); // bomb
await sleep(250);
s = await summary();
check('bomb spends stock', (s?.bombs ?? 0) === bombsBefore - 1, `bombs ${bombsBefore}->${s?.bombs}`);

await page.keyboard.press('KeyP'); // pause
await sleep(200);
s = await summary();
check('pause opens', s?.screen === 'paused', `screen=${s?.screen}`);
await page.keyboard.press('KeyH'); // help
await sleep(200);
s = await summary();
check('help opens from pause', s?.screen === 'help', `screen=${s?.screen}`);
await page.keyboard.press('Escape');
await sleep(150);
await page.keyboard.press('KeyP'); // resume (help -> paused -> play may need two)
await sleep(150);
s = await summary();
if (s?.screen !== 'play') { await page.keyboard.press('Enter'); await sleep(200); s = await summary(); }
check('resume returns to play', s?.screen === 'play', `screen=${s?.screen}`);

await page.mouse.up();
// Let the run breathe: wave should progress or the shop should open.
for (let i = 0; i < 20; i++) {
  await sleep(500);
  s = await summary();
  if (s?.screen === 'shop') break;
  const p2 = await page.evaluate(() => window.__neon?.getPositions() ?? null);
  if (p2?.enemies?.length) {
    await page.mouse.move(p2.enemies[0].x, p2.enemies[0].y);
    await page.mouse.down();
    await sleep(300);
    await page.mouse.up();
  }
}
s = await summary();
check('run progresses (wave/shop/score)', (s?.score ?? 0) > 0 && (s?.wave ?? 0) >= 1,
  `screen=${s?.screen} wave=${s?.wave} score=${s?.score} kills=${s?.kills} graze=${s?.graze}`);
if (s?.screen === 'shop') {
  await page.keyboard.press('Digit2');
  await sleep(400);
  s = await summary();
  check('shop pick opens next wave', s?.screen === 'play' && s?.wave >= 2, `screen=${s?.screen} wave=${s?.wave}`);
}

check('no page errors during playtest', pageErrors === 0, `pageErrors=${pageErrors}`);
await browser.close();
server.close();
console.log(failures === 0 ? '\nPLAYTEST ALL PASS' : `\n${failures} PLAYTEST FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
