// Capture renderer console + exceptions for a few seconds (optionally after reload).
// usage: node scripts/cdp-console.mjs [reload] [seconds]
const port = process.env.CDP_PORT || '9222';
const doReload = process.argv[2] === 'reload';
const seconds = Number(process.argv[3] || 4);

const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const pages = list.filter((t) => t.type === 'page');
const pool = pages.filter((t) => !/mode=lyrics/.test(t.url));
const target = pool.find((t) => /index\.html/.test(t.url)) || pool[0] || pages[0];
if (!target) {
  console.error('no page target');
  process.exit(1);
}

const ws = new WebSocket(target.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
const send = (method, params = {}) =>
  new Promise((resolve) => {
    const msgId = ++id;
    pending.set(msgId, resolve);
    ws.send(JSON.stringify({ id: msgId, method, params }));
  });

const out = [];
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg.result);
    pending.delete(msg.id);
    return;
  }
  if (msg.method === 'Runtime.consoleAPICalled') {
    const text = (msg.params.args || [])
      .map((a) => a.value ?? a.description ?? a.type)
      .join(' ');
    out.push(`[console.${msg.params.type}] ${text}`);
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    const d = msg.params.exceptionDetails;
    out.push(`[exception] ${d.text} ${d.exception?.description || ''} @ ${d.url || ''}:${d.lineNumber}`);
  }
  if (msg.method === 'Log.entryAdded') {
    const e = msg.params.entry;
    out.push(`[log.${e.level}] ${e.text} ${e.url || ''}`);
  }
});

await new Promise((r) => ws.addEventListener('open', r));
await send('Runtime.enable');
await send('Log.enable');
if (doReload) await send('Page.reload', { ignoreCache: true });
await new Promise((r) => setTimeout(r, seconds * 1000));
console.log(out.length ? out.join('\n') : '(no console output)');
ws.close();
process.exit(0);
