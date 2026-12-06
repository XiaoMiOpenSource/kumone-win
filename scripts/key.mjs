// Sends a real key chord through CDP's input pipeline (goes through
// before-input-event, unlike Runtime.evaluate's synthetic events).
const port = process.env.CDP_PORT || '9222';
const keys = (process.argv[2] || 'ctrl+v').split('+');

const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && !/mode=lyrics/.test(t.url)) || list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
const send = (method, params) => new Promise((res) => {
  const mid = ++id;
  pending.set(mid, res);
  ws.send(JSON.stringify({ id: mid, method, params }));
});
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg.result);
    pending.delete(msg.id);
  }
};
await new Promise((r) => (ws.onopen = r));

const MOD = { ctrl: 2, alt: 1, shift: 8, meta: 4 };
const codeFor = (k) => {
  const map = { v: ['v', 'KeyV', 86], c: ['c', 'KeyC', 67], x: ['x', 'KeyX', 88], a: ['a', 'KeyA', 65] };
  return map[k] || [k, 'Key' + k.toUpperCase(), k.toUpperCase().charCodeAt(0)];
};

let modifiers = 0;
let target = 'v';
for (const k of keys) {
  if (k in MOD) modifiers |= MOD[k];
  else target = k;
}
const [key, code, vk] = codeFor(target);
const base = { modifiers, key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk };
await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...base });
await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
console.log('sent', keys.join('+'));
ws.close();
