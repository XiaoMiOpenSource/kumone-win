// Capture the renderer at an emulated viewport size.
// usage: node scripts/shot.mjs 2560 1392 out.png [--home]
import fs from 'node:fs';
import process from 'node:process';

const [w = '2560', h = '1392', file = 'shot.png', flag] = process.argv.slice(2);
const port = process.env.CDP_PORT || '9222';

const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && !/mode=lyrics/.test(t.url || ''));
if (!page) throw new Error('no page target');

const ws = new WebSocket(page.webSocketDebuggerUrl);
let seq = 0;
const pending = new Map();
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  const fn = pending.get(msg.id);
  if (fn) {
    pending.delete(msg.id);
    fn(msg);
  }
});
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = (seq += 1);
    pending.set(id, (msg) => (msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result)));
    ws.send(JSON.stringify({ id, method, params }));
  });

if (flag === '--home') {
  await send('Runtime.evaluate', {
    expression: `window.__kumone.useNav.getState().push({ name: 'home' }); 'ok'`,
    returnByValue: true,
  });
}

await send('Emulation.setDeviceMetricsOverride', {
  width: Number(w),
  height: Number(h),
  deviceScaleFactor: 1,
  mobile: false,
});
await new Promise((r) => setTimeout(r, 900));
const shot = await send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
await send('Emulation.clearDeviceMetricsOverride');
ws.close();
console.log(file);
