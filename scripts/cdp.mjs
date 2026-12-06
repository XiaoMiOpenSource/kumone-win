// Minimal CDP driver: node scripts/cdp.mjs "<js expression>"
const expr = process.argv[2];
if (!expr) {
  console.error('usage: node cdp.mjs "<expression>"');
  process.exit(2);
}

const port = process.env.CDP_PORT || '9222';
const list = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json());
const pages = list.filter((t) => t.type === 'page');
const wantLyrics = process.argv[3] === 'lyrics';
const pool = wantLyrics ? pages.filter((t) => /mode=lyrics/.test(t.url)) : pages.filter((t) => !/mode=lyrics/.test(t.url));
const target = pool.find((t) => /index\.html|localhost|5178/.test(t.url)) || pool[0] || pages[0];
if (!target) {
  console.error('no page target', list.map((t) => [t.type, t.url]));
  process.exit(1);
}

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => {
  ws.addEventListener('open', res, { once: true });
  ws.addEventListener('error', rej, { once: true });
});

let seq = 0;
const pending = new Map();
ws.addEventListener('message', (ev) => {
  let msg;
  try {
    msg = JSON.parse(ev.data);
  } catch {
    return;
  }
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  }
});

const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

const res = await send('Runtime.evaluate', {
  expression: expr,
  awaitPromise: true,
  returnByValue: true,
  userGesture: true,
});
if (res.exceptionDetails) {
  console.error('EXCEPTION', JSON.stringify(res.exceptionDetails, null, 2));
  process.exit(1);
}
console.log(JSON.stringify(res.result.value, null, 2));
ws.close();
