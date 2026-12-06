/**
 * External (USB stick / SD card) storage on Android, through a small native SAF
 * plugin (`KumoneStorage`, see android/app/src/main/java/moe/kumone/app/).
 *
 * The fs shim has to stay synchronous, so this module keeps it happy: on boot
 * the files found on the external volume are hydrated into memory, and every
 * later write is mirrored there with a short debounce. Internal storage keeps
 * working as a fallback, so pulling the stick out never loses the session.
 */
import { dumpFs, hydrateFs, setFsSink } from './shims/fs';

export type PickResult = { ok: boolean; canceled?: boolean; name?: string; error?: string };
export type ExternalInfo = { active: boolean; name?: string; uri?: string; error?: string };

type StoragePlugin = {
  pick: () => Promise<{ ok: boolean; canceled?: boolean; uri?: string; name?: string; error?: string }>;
  detect: () => Promise<{ available: boolean; bound?: string; path?: string }>;
  info: () => Promise<{ active: boolean; mode?: string; uri?: string; path?: string; name?: string }>;
  list: () => Promise<{ files: string[] }>;
  read: (o: { name: string }) => Promise<{ data: string }>;
  write: (o: { name: string; data: string }) => Promise<{ ok: boolean }>;
  remove: (o: { name: string }) => Promise<{ ok: boolean }>;
  reset: () => Promise<{ ok: boolean }>;
  open: () => Promise<{ ok: boolean }>;
};

function plugin(): StoragePlugin | null {
  const cap = (window as unknown as { Capacitor?: { Plugins?: Record<string, unknown> } }).Capacitor;
  const found = cap?.Plugins?.KumoneStorage as StoragePlugin | undefined;
  return found || null;
}

/** fs path → flat, filesystem-safe name on the external volume. */
export function externalName(file: string): string {
  return String(file).replace(/\\/g, '/').replace(/\//g, '~') || 'untitled';
}

/** ...and back again. */
export function externalPath(name: string): string {
  return name.replace(/~/g, '/');
}

let pending = new Map<string, string | null>();
let timer: number | null = null;
let attached = false;
let lastError = '';

async function flush(): Promise<void> {
  const api = plugin();
  if (!api || !attached || pending.size === 0) return;
  const batch = pending;
  pending = new Map();
  for (const [file, data] of batch) {
    try {
      if (data === null) await api.remove({ name: externalName(file) });
      else await api.write({ name: externalName(file), data });
    } catch (err) {
      lastError = (err as Error)?.message || String(err);
      if (!pending.has(file)) pending.set(file, data);
    }
  }
}

function queue(file: string, data: string | null): void {
  pending.set(file, data);
  if (timer !== null) return;
  timer = window.setTimeout(() => {
    timer = null;
    void flush();
  }, 240);
}

/**
 * Reads the external volume into the fs shim. Must finish before the bridge is
 * built, because Netease reads cookies.json synchronously in its constructor.
 */
export async function attachExternalStore(): Promise<boolean> {
  const api = plugin();
  if (!api) return false;
  try {
    let info = await api.info();
    if (!info.active) {
      // first launch: if a USB stick or SD card is already mounted, use it right
      // away — no permission dialog, the folder lives under Android/data
      try {
        const found = await api.detect();
        if (found?.available) info = await api.info();
      } catch {
        /* nothing removable attached — stay on internal storage */
      }
    }
    if (!info.active) return false;
    const { files } = await api.list();
    const entries: Record<string, string> = {};
    for (const name of files || []) {
      try {
        const { data } = await api.read({ name });
        if (typeof data === 'string') entries[externalPath(name)] = data;
      } catch {
        /* skip unreadable entries instead of failing the whole boot */
      }
    }
    hydrateFs(entries);
    attached = true;
    setFsSink(queue);
    // the stick may be empty (or missing files added while it was unplugged):
    // push whatever only exists internally, so the two copies converge
    const onVolume = new Set(Object.keys(entries));
    for (const [file, data] of Object.entries(dumpFs())) {
      if (!onVolume.has(file)) queue(file, data);
    }
    return true;
  } catch (err) {
    lastError = (err as Error)?.message || String(err);
    return false;
  }
}

/** Lets the user choose the folder; copies what is already stored into it. */
export async function pickExternal(): Promise<PickResult> {
  const api = plugin();
  if (!api) return { ok: false, error: '此设备不支持外置存储选择' };
  let res: { ok: boolean; canceled?: boolean; name?: string; error?: string };
  try {
    res = await api.pick();
  } catch (err) {
    return { ok: false, error: (err as Error)?.message || '无法打开文件选择器' };
  }
  if (!res.ok) return res.canceled ? { ok: false, canceled: true } : { ok: false, error: res.error || '无法访问该位置' };

  attached = true;
  setFsSink(queue);
  const snapshot = dumpFs();
  for (const [file, data] of Object.entries(snapshot)) {
    try {
      await api.write({ name: externalName(file), data });
    } catch (err) {
      lastError = (err as Error)?.message || String(err);
    }
  }
  return { ok: true, name: res.name };
}

/** Forgets the folder and falls back to internal storage. */
export async function resetExternal(): Promise<{ ok: boolean; error?: string }> {
  const api = plugin();
  if (!api) return { ok: false, error: '此设备不支持外置存储' };
  try {
    const res = await api.reset();
    attached = false;
    setFsSink(null);
    return { ok: !!res.ok };
  } catch (err) {
    return { ok: false, error: (err as Error)?.message || String(err) };
  }
}

export async function externalInfo(): Promise<ExternalInfo> {
  const api = plugin();
  if (!api) return { active: false, error: '此设备不支持外置存储' };
  try {
    const info = await api.info();
    return { active: !!info.active, name: info.name, uri: info.uri, error: lastError || undefined };
  } catch (err) {
    return { active: false, error: (err as Error)?.message || String(err) };
  }
}

export async function openExternal(): Promise<boolean> {
  const api = plugin();
  if (!api) return false;
  try {
    const res = await api.open();
    return !!res.ok;
  } catch {
    return false;
  }
}

export function externalAttached(): boolean {
  return attached;
}
