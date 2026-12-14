// Copperfin Reach — headless Chrome playthrough test + screenshot driver.
// Serves game/ on localhost, drives Chrome over CDP with Node's built-in
// WebSocket and real key/mouse events, and checks the whole loop:
// title → cast → bite → tension fight → counted catch → ledger/shop →
// day end → restart, with zero external requests and zero console errors.
// Then it renders each ?shot= scene from shots.json into screenshots/
// (JPEG, 1280x480, under 256 KiB).
//   node test/chrome.test.mjs [--shoot-only]
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const CHROME = process.env.CHROME || '/home/hatch/workspace/.chrome/chrome-linux64/chrome';
const PORT = 8097;
const CDP_PORT = 9341;
const shootOnly = process.argv.includes('--shoot-only');

let passed = 0;
let failed = 0;
function check(name, ok, detail = '') {
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.log(`FAIL ${name} ${detail}`); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --- static server for game/ ---
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  try {
    const body = await readFile(join(root, 'game', rel));
    res.writeHead(200, { 'content-type': types[extname(rel)] ?? 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end('nope'); }
});
await new Promise((r) => server.listen(PORT, r));

// --- launch chrome ---
const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  `--remote-debugging-port=${CDP_PORT}`, '--window-size=1280,480',
  '--user-data-dir=/tmp/copperfin-chrome-profile', 'about:blank',
], { stdio: 'ignore' });

async function waitJson(url, timeout = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try { const r = await fetch(url); if (r.ok) return r.json(); } catch { /* retry */ }
    await sleep(200);
  }
  throw new Error(`no answer from ${url}`);
}

const targets = await waitJson(`http://127.0.0.1:${CDP_PORT}/json`);
const page = targets.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => { ws.onopen = r; });

let nextId = 1;
const pending = new Map();
const listeners = [];
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
  } else if (msg.method) {
    for (const fn of listeners) fn(msg);
  }
};
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = nextId++;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params }));
});

const consoleErrors = [];
const requests = [];
listeners.push((msg) => {
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    consoleErrors.push(msg.params.exceptionDetails?.exception?.description ?? 'exception');
  }
  if (msg.method === 'Network.requestWillBeSent') requests.push(msg.params.request.url);
});

await send('Page.enable');
await send('Runtime.enable');
await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 480, deviceScaleFactor: 1, mobile: false });

async function evaluate(expr) {
  const res = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description ?? 'eval failed');
  return res.result.value;
}
const snap = () => evaluate('window.__copperfin.snapshot()');
async function waitMode(modes, timeout = 12000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const s = await snap();
    if (modes.includes(s.mode)) return s;
    await sleep(150);
  }
  return snap();
}
async function key(code, down) {
  const vk = { Space: 32, KeyL: 76, KeyB: 66, KeyR: 82, KeyM: 77, Digit1: 49, Escape: 27 }[code] ?? 0;
  await send('Input.dispatchKeyEvent', {
    type: down ? 'keyDown' : 'keyUp', code, key: code === 'Space' ? ' ' : code.slice(-1),
    windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk,
  });
}
const tap = async (code) => { await key(code, true); await sleep(70); await key(code, false); };
async function mouse(type, x, y) {
  await send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 });
}

async function goto(query) {
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/${query}` });
  await sleep(900);
}

try {
  if (!shootOnly) {
    await goto('');
    let s = await snap();
    check('loads to title screen', s.mode === 'title', JSON.stringify(s));
    check('nine fish shadows cruise', s.shadows === 9, `shadows=${s.shadows}`);

    await tap('Space');
    s = await waitMode(['aim']);
    check('space starts the day (aim mode)', s.mode === 'aim', s.mode);

    // One full catch, retrying the cast if the fish wins.
    let caught = false;
    for (let attempt = 0; attempt < 4 && !caught; attempt++) {
      await mouse('mouseMoved', 860, 300);
      await sleep(120);
      await key('Space', true);
      await sleep(750);
      s = await snap();
      if (attempt === 0) check('holding space charges the cast', s.charging && s.power > 0.3, JSON.stringify(s));
      await key('Space', false);
      s = await waitMode(['wait', 'bite'], 6000);
      if (attempt === 0) check('cast lands and waits for a bite', ['wait', 'bite'].includes(s.mode), s.mode);
      if (s.mode === 'wait') await evaluate('window.__copperfin._test.forceBite()');
      s = await waitMode(['bite'], 3000);
      if (attempt === 0) check('bite window opens', s.mode === 'bite', s.mode);
      await tap('Space');
      s = await waitMode(['fight'], 3000);
      if (attempt === 0) check('strike hooks a fish', s.mode === 'fight' && !!s.hooked, JSON.stringify(s));
      // Fight: reel while tension is safe, ease off near the red.
      const start = Date.now();
      let reeling = false;
      while (Date.now() - start < 45000) {
        s = await snap();
        if (s.mode !== 'fight') break;
        if (!reeling && s.tension < 0.62) { await key('Space', true); reeling = true; }
        if (reeling && s.tension > 0.78) { await key('Space', false); reeling = false; }
        await sleep(120);
      }
      if (reeling) await key('Space', false);
      s = await snap();
      if (s.mode === 'caught') caught = true;
      else if (s.mode === 'aim') console.log(`     (attempt ${attempt + 1}: fish escaped, recasting)`);
    }
    check('tension fight lands a counted catch', caught && s.catches >= 1, JSON.stringify(s));
    check('catch pays coins and fills journal', s.coins > 40 && s.journalCount >= 1, JSON.stringify(s));

    await tap('Space'); // back to aim
    s = await waitMode(['aim']);
    check('cast again after catch', s.mode === 'aim', s.mode);

    await tap('KeyL');
    await sleep(250);
    s = await snap();
    check('ledger opens', s.overlay === 'ledger', String(s.overlay));
    await tap('Escape');
    await sleep(200);

    await evaluate('window.__copperfin._test.grantCoins(500)');
    await tap('KeyB');
    await sleep(250);
    s = await snap();
    check('shop opens', s.overlay === 'shop', String(s.overlay));
    const coinsBefore = s.coins;
    await tap('Digit1');
    await sleep(250);
    s = await snap();
    check('buying rod upgrade spends coins', s.shelf.rod === 1 && s.coins === coinsBefore - 60, JSON.stringify(s));
    await tap('Escape');
    await sleep(200);

    await tap('KeyM');
    await sleep(150);
    await tap('KeyM');

    await evaluate('window.__copperfin._test.setDayT(0.999)');
    s = await waitMode(['dayend'], 8000);
    check('day ends at nightfall', s.mode === 'dayend', s.mode);
    await tap('KeyR');
    s = await waitMode(['aim']);
    check('R starts a fresh day', s.mode === 'aim' && s.catches === 0 && s.coins === 40, JSON.stringify(s));

    const external = requests.filter((u) => !u.startsWith(`http://127.0.0.1:${PORT}`) && !u.startsWith('data:'));
    check('zero external network requests', external.length === 0, external.join(', '));
    check('zero console errors', consoleErrors.length === 0, consoleErrors.join(' | '));
  }

  // --- screenshots ---
  const shots = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8'));
  mkdirSync(join(root, 'screenshots'), { recursive: true });
  for (const shot of shots) {
    await goto(shot.query);
    await sleep(500);
    const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 84 });
    const buf = Buffer.from(data, 'base64');
    const path = join(root, 'screenshots', shot.name);
    writeFileSync(path, buf);
    check(`screenshot ${shot.name} ≤256KiB`, buf.length <= 262144 && existsSync(path),
      `${statSync(path).size} bytes`);
    console.log(`     ${shot.name}: ${buf.length} bytes`);
  }
  const shotErrors = consoleErrors.length;
  check('no console errors in shot scenes', shotErrors === 0, consoleErrors.join(' | '));
} finally {
  ws.close();
  chrome.kill();
  server.close();
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
