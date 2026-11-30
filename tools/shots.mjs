// Take WILDHOLLOW's screenshots with Puppeteer and probe the live game for console
// errors. Serves game/ on a local port, opens each ?shot= scene at 1280x720, waits
// for window.__shotReady, and saves a JPEG. Then it plays the live game: starts it,
// walks, gathers and opens the craft menu, and reports any console error or failed
// request. Usage: node tools/shots.mjs [--seed N]
import { createServer } from 'node:http';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from '/home/hatch/workspace/shot-token/node_modules/puppeteer/lib/puppeteer/puppeteer.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(here, '..');
const gameDir = join(root, 'game');
const shotsDir = join(root, 'screenshots');
const seed = process.argv.includes('--seed') ? process.argv[process.argv.indexOf('--seed') + 1] : '7';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  let pathname = url.pathname === '/' ? '/index.html' : url.pathname;
  const file = join(gameDir, decodeURIComponent(pathname));
  try {
    const data = readFileSync(file);
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
});
await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
const port = server.address().port;

const shots = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8'));
const browser = await puppeteer.launch({
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--window-size=1280,720'],
});
const errors = [];
const failedRequests = [];
let exitCode = 0;

async function probeShot(shot) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`${shot.name}: ${msg.text()}`);
  });
  page.on('pageerror', (err) => errors.push(`${shot.name}: pageerror ${err.message}`));
  page.on('requestfailed', (req) => failedRequests.push(`${shot.name}: ${req.url()} ${req.failure()?.errorText}`));
  await page.goto(`http://127.0.0.1:${port}/index.html?shot=${shot.shot}&seed=${seed}`, { waitUntil: 'networkidle0' });
  await page.waitForFunction('window.__shotReady === true', { timeout: 30000 });
  const path = join(shotsDir, shot.name);
  await page.screenshot({ path, type: 'jpeg', quality: 85 });
  const bytes = statSync(path).size;
  console.log(`${shot.name}: ${bytes} bytes${bytes > 262144 ? '  *** OVER 256 KiB ***' : ''}`);
  if (bytes > 262144) exitCode = 1;
  await page.close();
}

for (const shot of shots) await probeShot(shot);

// Live play probe: start the game, walk around, gather, open the craft menu.
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(`live: ${msg.text()}`);
});
page.on('pageerror', (err) => errors.push(`live: pageerror ${err.message}`));
page.on('requestfailed', (req) => failedRequests.push(`live: ${req.url()}`));
await page.goto(`http://127.0.0.1:${port}/index.html?seed=${seed}`, { waitUntil: 'networkidle0' });
await new Promise((r) => setTimeout(r, 800));
await page.keyboard.press('Space'); // start the game
await new Promise((r) => setTimeout(r, 500));
await page.keyboard.down('KeyD');
await new Promise((r) => setTimeout(r, 1200));
await page.keyboard.up('KeyD');
await page.keyboard.down('KeyW');
await new Promise((r) => setTimeout(r, 900));
await page.keyboard.up('KeyW');
await page.keyboard.down('KeyE');
await new Promise((r) => setTimeout(r, 1500));
await page.keyboard.up('KeyE');
await page.keyboard.press('Space'); // swing
await page.keyboard.press('KeyC'); // craft menu
await new Promise((r) => setTimeout(r, 400));
const livePath = join(root, 'tools', 'live-probe.jpg');
await page.screenshot({ path: livePath, type: 'jpeg', quality: 85 });
console.log(`live probe: ${statSync(livePath).size} bytes`);
const state = await page.evaluate(() => {
  const status = document.getElementById('status')?.textContent;
  return { status, shotReady: window.__shotReady };
});
console.log('live status:', JSON.stringify(state));
await page.close();

console.log(`console errors: ${errors.length}`, errors);
console.log(`failed requests: ${failedRequests.length}`, failedRequests);
if (errors.length > 0 || failedRequests.length > 0) exitCode = 1;
await browser.close();
server.close();
process.exit(exitCode);
