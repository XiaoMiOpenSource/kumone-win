/**
 * Minimal `Buffer` for the WebView build.
 *
 * The Electron modules (`electron/netease.cjs`, `electron/unblock-meta.cjs`) only
 * use four things: `Buffer.from(str, 'utf8'|'base64'|'hex')`, `Buffer.concat(list)`,
 * `Buffer.alloc(n)` and `.toString('hex'|'utf8'|'base64')`. Everything else is a
 * plain Uint8Array, so this is a factory rather than a real subclass — subclassing
 * Uint8Array makes the static side clash with `Uint8Array.from` in TypeScript.
 */

const enc = new TextEncoder();
const dec = new TextDecoder();

export type MiniBuffer = Uint8Array & { toString(encoding?: string): string };

function toUtf8Bytes(text: string): Uint8Array {
  return enc.encode(text);
}

function fromBase64(text: string): Uint8Array {
  const clean = text.replace(/[^A-Za-z0-9+/=]/g, '');
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

function toHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

function fromHex(text: string): Uint8Array {
  const clean = text.replace(/[^0-9a-fA-F]/g, '');
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i += 1) out[i] = parseInt(clean.substr(i * 2, 2), 16);
  return out;
}

function wrap(bytes: Uint8Array): MiniBuffer {
  const buf = bytes as MiniBuffer;
  buf.toString = (encoding = 'utf8') => {
    if (encoding === 'hex') return toHex(buf);
    if (encoding === 'base64') {
      let bin = '';
      for (let i = 0; i < buf.length; i += 1) bin += String.fromCharCode(buf[i]);
      return btoa(bin);
    }
    return dec.decode(buf);
  };
  return buf;
}

const BufferShim = {
  from(value: string | ArrayLike<number> | ArrayBuffer, encoding = 'utf8'): MiniBuffer {
    if (typeof value === 'string') {
      const bytes = encoding === 'base64' ? fromBase64(value) : encoding === 'hex' ? fromHex(value) : toUtf8Bytes(value);
      return wrap(bytes);
    }
    if (value instanceof ArrayBuffer) return wrap(new Uint8Array(value));
    return wrap(Uint8Array.from(value as ArrayLike<number>));
  },
  alloc(size: number): MiniBuffer {
    return wrap(new Uint8Array(size));
  },
  concat(list: ArrayLike<number>[]): MiniBuffer {
    const total = list.reduce((n, item) => n + item.length, 0);
    const out = new Uint8Array(total);
    let at = 0;
    for (const item of list) {
      out.set(item as ArrayLike<number>, at);
      at += item.length;
    }
    return wrap(out);
  },
  isBuffer(value: unknown): boolean {
    return value instanceof Uint8Array;
  },
};

/** Installs the shim only when the runtime has no real Buffer (i.e. in the browser). */
export function installBufferShim(): void {
  const scope = globalThis as unknown as { Buffer?: typeof BufferShim };
  if (!scope.Buffer) scope.Buffer = BufferShim;
}

export { BufferShim };
