// Measures the responsive layout at several viewport widths via CDP emulation.
// usage: node scripts/layout-test.mjs [1280 1920 2560 3840]
import process from 'node:process';

const port = process.env.CDP_PORT || '9222';
const widths = process.argv.slice(2).map(Number).filter(Boolean);
const sizes = widths.length ? widths : [1280, 1600, 1920, 2560, 3000, 3840];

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

const probe = `(() => {
  const q = (s) => document.querySelector(s);
  const rect = (el) => (el ? el.getBoundingClientRect() : null);
  const page = q('.page');
  const row = q('.row');
  const pr = rect(page);
  const card = q('.row .card');
  const cs = (s, p) => { const el = q(s); return el ? getComputedStyle(el)[p] : null; };
  return JSON.stringify({
    vw: innerWidth, vh: innerHeight,
    pageW: pr ? Math.round(pr.width) : 0,
    pageMax: cs('.page', 'maxWidth'),
    sidebar: Math.round(rect(q('.sidebar'))?.width || 0),
    chrome: Math.round(rect(q('.chrome'))?.height || 0),
    player: Math.round(rect(q('.player'))?.height || 0),
    cols: row && getComputedStyle(row).gridTemplateColumns !== 'none'
      ? getComputedStyle(row).gridTemplateColumns.split(' ').length : 0,
    cardW: card ? Math.round(rect(card).width) : 0,
    cardH: card ? Math.round(rect(card).height) : 0,
    fsTitle: cs('.page-title', 'fontSize'),
    fsCard: cs('.card-title', 'fontSize'),
    overflow: row ? row.scrollWidth - Math.round(row.getBoundingClientRect().width) : 0,
  });
})()`;

for (const width of sizes) {
  const height = Math.round(width * 0.58);
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 0, mobile: false });
  await new Promise((r) => setTimeout(r, 700));
  const out = await send('Runtime.evaluate', { expression: probe, returnByValue: true, awaitPromise: true });
  console.log(String(width).padStart(5), out.result.value);
}

await send('Emulation.clearDeviceMetricsOverride');
ws.close();
