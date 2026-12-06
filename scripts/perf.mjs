// Scroll frame-time probe over CDP.  usage: node scripts/perf.mjs [seconds]
const port = process.env.CDP_PORT || '9222';
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const pages = list.filter((t) => t.type === 'page');
const target =
  pages.find((t) => !/mode=lyrics/.test(t.url) && /index\.html|localhost|5178/.test(t.url)) ||
  pages.find((t) => !/mode=lyrics/.test(t.url)) ||
  pages[0];
if (!target) {
  console.error('no page target');
  process.exit(1);
}
const seconds = Number(process.argv[2] || 3);
const expr = `(async () => {
  const el = document.querySelector('.content') || document.querySelector('.page');
  const box = document.querySelector('.page') || el;
  const start = box.scrollHeight > box.clientHeight ? box : el;
  const frames = [];
  let last = performance.now();
  let run = true;
  const tick = (ts) => {
    frames.push(ts - last);
    last = ts;
    if (run) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  const end = performance.now() + ${seconds * 1000};
  let dir = 1;
  while (performance.now() < end) {
    if (!start) break;
    const max = Math.max(0, start.scrollHeight - start.clientHeight);
    start.scrollTop += 18 * dir;
    if (start.scrollTop >= max) dir = -1;
    if (start.scrollTop <= 0) dir = 1;
    await new Promise((r) => setTimeout(r, 10));
  }
  run = false;
  await new Promise((r) => setTimeout(r, 120));
  const f = frames.slice(4);
  const sorted = [...f].sort((a, b) => a - b);
  const avg = f.reduce((a, b) => a + b, 0) / Math.max(1, f.length);
  const p95 = sorted[Math.floor(sorted.length * 0.95)] || 0;
  const p99 = sorted[Math.floor(sorted.length * 0.99)] || 0;
  const long = f.filter((d) => d > 20).length;
  const gl = getComputedStyle(document.querySelector('.chrome')).backdropFilter;
  return JSON.stringify({
    frames: f.length,
    fps: Math.round(1000 / avg * 10) / 10,
    avgMs: Math.round(avg * 10) / 10,
    p95Ms: Math.round(p95 * 10) / 10,
    p99Ms: Math.round(p99 * 10) / 10,
    longFrames: long,
    longPct: Math.round((long / Math.max(1, f.length)) * 1000) / 10,
    chromeBlur: gl,
    scrollingClass: document.body.classList.contains('scrolling'),
  });
})()`;

const ws = new WebSocket(target.webSocketDebuggerUrl);
let id = 0;
const inflight = new Map();
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  const p = inflight.get(msg.id);
  if (p) {
    inflight.delete(msg.id);
    p(msg);
  }
});
await new Promise((res) => ws.addEventListener('open', res, { once: true }));
const value = await new Promise((resolve, reject) => {
  id += 1;
  inflight.set(id, (msg) => {
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result?.result?.value);
  });
  ws.send(
    JSON.stringify({
      id,
      method: 'Runtime.evaluate',
      params: { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true },
    })
  );
});
console.log(value);
ws.close();
process.exit(0);
