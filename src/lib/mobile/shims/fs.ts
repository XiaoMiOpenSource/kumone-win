/**
 * `fs` shim — an in-memory file table with two persistence backends.
 *
 * The Electron modules only ever touch `cookies.json` and `device-id`, so a flat
 * namespace keyed by path is enough. Reads must stay synchronous (Node API), so
 * everything lives in memory; each write is then flushed to the external store
 * (a USB stick picked through SAF) when one is attached, and to localStorage as
 * a fallback so a session survives without it.
 */

const PREFIX = 'kumone.fs:';

/** file path → contents, the source of truth for synchronous reads. */
const memory = new Map<string, string>();

/** Receives every write; `null` data means "this file was deleted". */
type Sink = (file: string, data: string | null) => void;

let sink: Sink | null = null;

/** Route every write to an external store; pass null to stop. */
export function setFsSink(next: Sink | null): void {
  sink = next;
}

/** Preload values read back from the external store — external data wins. */
export function hydrateFs(entries: Record<string, string>): void {
  for (const [file, data] of Object.entries(entries)) memory.set(file, data);
}

/** Snapshot of everything currently held, for migrating to a new location. */
export function dumpFs(): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const stored = localStorage.key(i);
      if (!stored || !stored.startsWith(PREFIX)) continue;
      const value = localStorage.getItem(stored);
      if (value !== null) out[stored.slice(PREFIX.length)] = value;
    }
  } catch {
    /* private mode — whatever is in memory still gets migrated */
  }
  memory.forEach((value, file) => {
    out[file] = value;
  });
  return out;
}

function key(file: string): string {
  return PREFIX + String(file).replace(/\\/g, '/');
}

function enoent(file: string): Error {
  return Object.assign(new Error(`ENOENT: no such file or directory, open '${file}'`), {
    code: 'ENOENT',
    path: file,
  });
}

function readFileSync(file: string, _encoding?: string): string {
  const cached = memory.get(file);
  if (cached !== undefined) return cached;
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(key(file));
  } catch {
    stored = null;
  }
  if (stored === null) throw enoent(file);
  memory.set(file, stored);
  return stored;
}

function writeFileSync(file: string, data: string): void {
  const text = String(data);
  memory.set(file, text);
  try {
    localStorage.setItem(key(file), text);
  } catch {
    /* quota exceeded or private mode — memory / the external store still has it */
  }
  try {
    sink?.(file, text);
  } catch {
    /* best effort: the next write retries */
  }
}

function existsSync(file: string): boolean {
  if (memory.has(file)) return true;
  try {
    return localStorage.getItem(key(file)) !== null;
  } catch {
    return false;
  }
}

function unlinkSync(file: string): void {
  memory.delete(file);
  try {
    localStorage.removeItem(key(file));
  } catch {
    /* ignore */
  }
  try {
    sink?.(file, null);
  } catch {
    /* ignore */
  }
}

function mkdirSync(): void {
  /* nothing to create in a flat store */
}

export { readFileSync, writeFileSync, existsSync, unlinkSync, mkdirSync };

export default { readFileSync, writeFileSync, existsSync, unlinkSync, mkdirSync };
