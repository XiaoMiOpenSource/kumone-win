/**
 * Copies the desktop login (cookies + device id) into the Android WebView.
 *
 * Usage:
 *   adb forward tcp:9333 localabstract:webview_devtools_remote_<pid>
 *   node scripts/push-login.mjs
 *
 * Env: CDP_PORT (default 9333), DESKTOP_SESSION (default %APPDATA%/Kumone/session)
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const port = process.env.CDP_PORT || '9333';
const session =
  process.env.DESKTOP_SESSION || path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData/Roaming'), 'Kumone', 'session');

const cookies = fs.readFileSync(path.join(session, 'cookies.json'), 'utf8');
const devicePath = path.join(session, 'device-id');
const device = fs.existsSync(devicePath) ? fs.readFileSync(devicePath, 'utf8').trim() : '';

const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = targets.find((t) => t.type === 'page');
if (!page) throw new Error('no page target on the WebView');

const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();

function send(method, params) {
  const msgId = ++id;
  return new Promise((resolve, reject) => {
    pending.set(msgId, { resolve, reject });
    ws.send(JSON.stringify({ id: msgId, method, params }));
  });
}

ws.addEventListener('message', (event) => {
  const data = JSON.parse(event.data);
  if (data.id && pending.has(data.id)) {
    const { resolve, reject } = pending.get(data.id);
    pending.delete(data.id);
    if (data.error) reject(new Error(data.error.message));
    else resolve(data.result);
  }
});

await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true });
  ws.addEventListener('error', reject, { once: true });
});

async function evaluate(expression) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result?.value;
}

const expression = `
(() => {
  const P = 'kumone.fs:';
  localStorage.setItem(P + '/data/kumone/cookies.json', ${JSON.stringify(cookies)});
  localStorage.setItem(P + '/data/kumone/device-id', ${JSON.stringify(device)});
  return {
    cookies: (localStorage.getItem(P + '/data/kumone/cookies.json') || '').length,
    device: (localStorage.getItem(P + '/data/kumone/device-id') || '').length,
  };
})()`;

console.log(await evaluate(expression));
ws.close();
