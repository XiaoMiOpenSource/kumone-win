/**
 * `fs` shim — a synchronous key/value store on top of localStorage.
 *
 * Only cookies and the device id are persisted by the Electron modules, so a
 * flat namespace keyed by "path" is enough; `mkdirSync` is a no-op and reads of
 * missing files throw an ENOENT-shaped error exactly like Node does.
 */

const PREFIX = 'kumone.fs:';

function key(file: string): string {
  return PREFIX + String(file).replace(/\\/g, '/');
}

function enoent(file: string): Error {
  return Object.assign(new Error(`ENOENT: no such file or directory, open '${file}'`), {
    code: 'ENOENT',
    path: file,
  });
}

function readFileSync(file: string, encoding?: string): string {
  const raw = localStorage.getItem(key(file));
  if (raw === null) throw enoent(file);
  return encoding ? raw : raw;
}

function writeFileSync(file: string, data: string): void {
  localStorage.setItem(key(file), String(data));
}

function existsSync(file: string): boolean {
  return localStorage.getItem(key(file)) !== null;
}

function unlinkSync(file: string): void {
  localStorage.removeItem(key(file));
}

function mkdirSync(): void {
  /* nothing to create in a flat store */
}

export { readFileSync, writeFileSync, existsSync, unlinkSync, mkdirSync };

export default { readFileSync, writeFileSync, existsSync, unlinkSync, mkdirSync };
