// SUNSET COAST GRAND PRIX headless test: serves game/, plays it like a
// player in headless Chrome, takes the four screenshots from shots.json,
// checks the race logic (laps count, the finish arrives, the screenshots
// show a race in progress), and checks the dossier reproduces byte for
// byte across two main.ts runs.
// Run from the entry root:  node test-headless.mjs
// Requires: puppeteer-core in ../chromium-cdp/node_modules, Chrome at
// ../chromium-cdp/chrome-extract/opt/google/chrome/chrome, and
// `node serve.ts --port 8094` running (or start it first; this script
// does not start the server).
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const require = createRequire('/home/hatch/workspace/chromium-cdp/package.json');
const puppeteer = require('puppeteer-core');

const ROOT = new URL('.', import.meta.url).pathname;
const BASE = 'http://127.0.0.1:8094';
const SHOTS = JSON.parse(readFileSync(join(ROOT, 'shots.json'), 'utf8'));

let passed = 0;
let failed = 0;
function check(name, ok, detail = '') {
  if (ok) {
    passed += 1;
    console.log(`PASS ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    failed += 1;
    console.log(`FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

const browser = await puppeteer.launch({
  executablePath: '/home/hatch/workspace/chromium-cdp/chrome-extract/opt/google/chrome/chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1280,720'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });
const errors = [];
const requests = new Set();
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});
page.on('pageerror', (err) => errors.push(String(err)));
page.on('request', (req) => requests.add(req.url()));
page.on('requestfailed', (req) => errors.push(`REQFAIL ${req.url()}`));

// --- Boot + live play: title screen, start with Enter, drive, watch the race move. ---
await page.goto(`${BASE}/index.html?seed=7`, { waitUntil: 'load', timeout: 30000 });
await sleep(1200);
const booted = await page.evaluate(() => !!document.getElementById('game') && window.__race && window.__race.screen === 'title');
check('boots to the title screen', booted);

await page.keyboard.press('Enter');
await sleep(500);
const counting = await page.evaluate(() => window.__race.screen);
check('Enter starts the countdown', counting === 'countdown', counting);
await sleep(3200);
// Drive like a player who can see the road: hold the throttle and steer
// toward the bend ahead, re-reading the hint twice a second.
await page.keyboard.down('KeyW');
let steering = null;
const steerUntil = Date.now() + 18000;
while (Date.now() < steerUntil) {
  const hint = await page.evaluate(() => window.__race.steerHint);
  const want = hint > 0.12 ? 'KeyD' : hint < -0.12 ? 'KeyA' : null;
  if (want !== steering) {
    if (steering) await page.keyboard.up(steering);
    if (want) await page.keyboard.down(want);
    steering = want;
  }
  await sleep(200);
}
if (steering) await page.keyboard.up(steering);
await page.keyboard.up('KeyW');
const live = await page.evaluate(() => window.__race);
check('live play: the car moves', live.speedKmh > 20 && live.progress > 400, `speed ${live.speedKmh} km/h, progress ${live.progress}px`);
check('live play: completes a lap', live.lap >= 2 || live.progress > 4600, `lap ${live.lap}, progress ${live.progress}px`);
check('live play: race screen', live.screen === 'race', live.screen);
check('no console errors during live play', errors.length === 0, errors.slice(0, 3).join(' | '));
const offsite = [...requests].filter((u) => !u.startsWith('http://127.0.0.1:8094') && !u.startsWith('data:'));
check('no network request leaves localhost', offsite.length === 0, offsite.slice(0, 3).join(', '));

// --- Screenshots: each ?shot scene paints and sets __shotReady. ---
mkdirSync(join(ROOT, 'screenshots'), { recursive: true });
const shotStates = {};
for (const shot of SHOTS) {
  const shotPage = await browser.newPage();
  await shotPage.setViewport({ width: 1280, height: 720 });
  const shotErrors = [];
  shotPage.on('pageerror', (err) => shotErrors.push(String(err)));
  shotPage.on('console', (msg) => {
    if (msg.type() === 'error') shotErrors.push(msg.text());
  });
  await shotPage.goto(`${BASE}/index.html${shot.query}`, { waitUntil: 'load', timeout: 30000 });
  try {
    await shotPage.waitForFunction(() => window.__shotReady === true, { timeout: 30000 });
  } catch {
    check(`shot ${shot.name} paints`, false, 'timed out waiting for __shotReady');
    await shotPage.close();
    continue;
  }
  await sleep(300);
  shotStates[shot.name] = await shotPage.evaluate(() => window.__race);
  const file = join(ROOT, 'screenshots', shot.name);
  await shotPage.screenshot({ path: file, type: 'jpeg', quality: 85 });
  const size = statSync(file).size;
  check(`shot ${shot.name} paints`, shotErrors.length === 0, shotErrors.slice(0, 2).join(' | '));
  check(`shot ${shot.name} under 256 KiB`, size <= 262144, `${size} bytes`);
  await shotPage.close();
}
check('start shot: on the grid at the lights', shotStates['1-start.jpg'] && shotStates['1-start.jpg'].screen === 'countdown' && shotStates['1-start.jpg'].lap === 1, JSON.stringify(shotStates['1-start.jpg']));
check('play shot: racing on lap 2', shotStates['2-play.jpg'] && shotStates['2-play.jpg'].screen === 'race' && shotStates['2-play.jpg'].lap >= 2, JSON.stringify(shotStates['2-play.jpg']));
check('duel shot: racing on lap 3', shotStates['3-duel.jpg'] && shotStates['3-duel.jpg'].screen === 'race' && shotStates['3-duel.jpg'].lap >= 3, JSON.stringify(shotStates['3-duel.jpg']));
check('duel shot: a rival is close enough to fight', shotStates['3-duel.jpg'] && shotStates['3-duel.jpg'].rivalNear < 300, `nearest rival ${shotStates['3-duel.jpg']?.rivalNear}px`);
check('end shot: the race finishes', shotStates['4-end.jpg'] && shotStates['4-end.jpg'].screen === 'finished', JSON.stringify(shotStates['4-end.jpg']));

// --- Dossier: two runs must write identical bytes. ---
for (const dir of ['out1', 'out2']) {
  rmSync(join(ROOT, dir), { recursive: true, force: true });
  mkdirSync(join(ROOT, dir), { recursive: true });
  execFileSync('node', ['main.ts'], { cwd: ROOT, env: { ...process.env, MAKEFUN_OUTPUT_DIR: join(ROOT, dir) }, stdio: 'pipe' });
}
const d1 = readFileSync(join(ROOT, 'out1', 'dossier.json'));
const d2 = readFileSync(join(ROOT, 'out2', 'dossier.json'));
check('dossier byte-identical across two runs', d1.equals(d2), `${d1.length} bytes`);
const dossier = JSON.parse(d1.toString('utf8'));
check('dossier holds 4 images', Array.isArray(dossier.images) && dossier.images.length === 4, `found ${dossier.images?.length}`);
check('dossier holds game source', typeof dossier.text === 'string' && dossier.text.length > 5000, `${dossier.text?.length} chars`);
const shotFiles = ['1-start.jpg', '2-play.jpg', '3-duel.jpg', '4-end.jpg'];
for (const name of shotFiles) {
  const p = join(ROOT, 'screenshots', name);
  check(`screenshots/${name} exists`, existsSync(p));
}
rmSync(join(ROOT, 'out1'), { recursive: true, force: true });
rmSync(join(ROOT, 'out2'), { recursive: true, force: true });

await browser.close();
console.log(`\nheadless test: ${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
