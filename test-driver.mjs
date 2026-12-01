// Emberfall Vale — headless play-test driver (Node 22 stdlib only).
// Launches the Playwright chromium binary headless, drives it over CDP with
// the built-in WebSocket, and: loads the game, screenshots the four staged
// scenes, plays a scripted session by dispatching key/mouse events, and
// reports console errors. Usage:
//   node test-driver.mjs <port>   (serve.ts must be running on <port>)
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const port = Number(process.argv[2] ?? 8080);
const CHROME = `${process.env.HOME}/.cache/ms-playwright/chromium-1148/chrome-linux/chrome`;
const shotDir = new URL('./screenshots/', import.meta.url).pathname;
mkdirSync(shotDir, { recursive: true });

const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  '--remote-debugging-port=9223', '--window-size=1280,800', 'about:blank',
], { stdio: 'ignore' });

async function getWsUrl() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch('http://127.0.0.1:9223/json/version');
      const j = await res.json();
      return j.webSocketDebuggerUrl;
    } catch { await sleep(250); }
  }
  throw new Error('chrome did not start CDP');
}

let msgId = 0;
const pending = new Map();
let ws;
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

const errors = [];
async function main() {
  const browserWs = await getWsUrl();
  ws = new WebSocket(browserWs);
  await new Promise((r) => { ws.onopen = r; });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { resolve, reject } = pending.get(m.id);
      pending.delete(m.id);
      m.error ? reject(new Error(m.error.message)) : resolve(m.result);
    }
    if (m.method === 'Runtime.exceptionThrown') {
      errors.push('EXCEPTION: ' + JSON.stringify(m.params.exceptionDetails).slice(0, 500));
    }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      errors.push('CONSOLE ERROR: ' + m.params.args.map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 300));
    }
  };
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const sendT = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++msgId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ sessionId, id, method, params }));
  });
  await sendT('Runtime.enable');
  await sendT('Page.enable');
  await sendT('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

  async function shot(name, url, format = 'png') {
    await sendT('Page.navigate', { url });
    await sleep(2200);
    const ready = await evalJs(`window.__shotReady === true`);
    const { data } = await sendT('Page.captureScreenshot', { format });
    writeFileSync(`${shotDir}${name}`, Buffer.from(data, 'base64'));
    console.log(`shot ${name} saved (ready=${ready})`);
  }
  async function evalJs(expr) {
    const r = await sendT('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400));
    return r.result.value;
  }
  async function key(type, code, k) {
    await sendT('Input.dispatchKeyEvent', { type, code, key: k, windowsVirtualKeyCode: 0 });
  }
  async function press(code, k) { await key('keyDown', code, k); await sleep(60); await key('keyUp', code, k); }
  async function hold(code, k, ms) { await key('keyDown', code, k); await sleep(ms); await key('keyUp', code, k); }
  async function click(x, y) {
    await sendT('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await sleep(50);
    await sendT('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  }

  const base = `http://localhost:${port}/index.html`;
  // 1. Title screen.
  await shot('1-title.png', `${base}?shot=title&seed=1`);
  // 2. Day scene.
  await shot('2-day.png', `${base}?shot=day&seed=1`);
  console.log('day state:', await evalJs(`JSON.stringify(window.__emberfall.state)`));
  // 3. Night scene.
  await shot('3-night.png', `${base}?shot=night&seed=1`);
  console.log('night state:', await evalJs(`JSON.stringify(window.__emberfall.state)`));
  // 4. Game-over scene.
  await shot('4-over.png', `${base}?shot=over&seed=1`);
  console.log('over state:', await evalJs(`JSON.stringify(window.__emberfall.state)`));

  // 5. Live play-test: start, walk, swing, build, pause, resume.
  await sendT('Page.navigate', { url: base });
  await sleep(1500);
  await press('Enter', 'Enter');
  await sleep(500);
  await hold('KeyD', 'd', 1200);
  await hold('KeyW', 'w', 800);
  await click(900, 300); // swing toward upper right
  await sleep(400);
  await click(700, 500);
  await sleep(400);
  await press('Digit1', '1'); // try campfire (probably can't afford yet — fine)
  await press('KeyE', 'e'); // eat a berry
  await sleep(300);
  await press('KeyP', 'p'); // pause
  await sleep(300);
  console.log('paused state:', await evalJs(`JSON.stringify(window.__emberfall.state)`));
  await press('KeyP', 'p'); // resume
  await sleep(2500);
  const live = await evalJs(`JSON.stringify(window.__emberfall.state)`);
  console.log('live state:', live);
  // Screenshot the live session too (as a sanity check, not a submitted shot).
  const { data } = await sendT('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${shotDir}live-check.png`, Buffer.from(data, 'base64'));
  console.log('live-check.png saved');

  console.log(errors.length === 0 ? 'NO CONSOLE ERRORS' : `ERRORS (${errors.length}):\n${errors.join('\n')}`);
  chrome.kill();
  process.exit(errors.length === 0 ? 0 : 1);
}

main().catch((e) => { console.error('DRIVER FAILED:', e.message); chrome.kill(); process.exit(2); });
