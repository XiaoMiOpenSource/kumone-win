/**
 * `crypto` shim backed by crypto-js, for the WebView build.
 *
 * Covers exactly the surface the Electron modules touch:
 *   createHash('md5')  -> hex digest
 *   createCipheriv('aes-128-ecb', key, null) -> setAutoPadding/update/final
 *   randomInt(max)
 *   randomBytes / randomUUID for completeness
 */
import CryptoJS from 'crypto-js';

const decoder = new TextDecoder();

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

/**
 * CryptoJS WordArray.create() takes 32-bit words, not bytes — parsing the hex
 * form is the only lossless way to hand it a byte array.
 */
function toWordArray(bytes: Uint8Array): CryptoJS.lib.WordArray {
  return CryptoJS.enc.Hex.parse(bytesToHex(bytes));
}

function bytesFromWordArray(wordArray: CryptoJS.lib.WordArray): Uint8Array {
  const hex = wordArray.toString(CryptoJS.enc.Hex);
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

function createHash(algorithm: string) {
  if (algorithm !== 'md5') throw new Error(`unsupported hash ${algorithm}`);
  const chunks: Uint8Array[] = [];
  return {
    update(data: string | Uint8Array) {
      chunks.push(typeof data === 'string' ? new TextEncoder().encode(data) : data);
      return this;
    },
    digest(encoding: 'hex' | 'base64' = 'hex') {
      const all = chunks.reduce((acc, chunk) => concat(acc, chunk), new Uint8Array(0));
      const word = toWordArray(all);
      const md5 = CryptoJS.MD5(word);
      return encoding === 'base64' ? md5.toString(CryptoJS.enc.Base64) : md5.toString(CryptoJS.enc.Hex);
    },
  };
}

function createCipheriv(algorithm: string, key: Uint8Array | string, _iv: unknown) {
  if (algorithm !== 'aes-128-ecb') throw new Error(`unsupported cipher ${algorithm}`);
  const keyText = typeof key === 'string' ? key : decoder.decode(key);
  let pending: Uint8Array[] = [];

  return {
    setAutoPadding() {
      /* PKCS#7 is always on, like Node's default */
      return this;
    },
    update(chunk: Uint8Array | string) {
      pending.push(typeof chunk === 'string' ? new TextEncoder().encode(chunk) : chunk);
      return new Uint8Array(0);
    },
    final() {
      const all = pending.reduce((acc, item) => concat(acc, item), new Uint8Array(0));
      pending = [];
      const message = toWordArray(all);
      const encrypted = CryptoJS.AES.encrypt(message, CryptoJS.enc.Utf8.parse(keyText), {
        mode: CryptoJS.mode.ECB,
        padding: CryptoJS.pad.Pkcs7,
      });
      return bytesFromWordArray(encrypted.ciphertext);
    },
  };
}

function randomInt(max: number): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] % max;
}

function randomBytes(size: number): Uint8Array {
  const out = new Uint8Array(size);
  crypto.getRandomValues(out);
  return out;
}

function randomUUID(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = randomBytes(16);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export { createHash, createCipheriv, randomInt, randomBytes, randomUUID };

export default { createHash, createCipheriv, randomInt, randomBytes, randomUUID };

