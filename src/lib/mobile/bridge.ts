/**
 * WebView bridge — a drop-in replacement for the Electron preload bridge.
 *
 * The renderer talks to the outside world exclusively through `window.kumone`,
 * so the Android build simply installs this object before React mounts. All the
 * NetEase / unblock logic is the very same code that runs in the Electron main
 * process; it is bundled into the WebView with three tiny shims (`crypto`, `fs`,
 * `path`) and CapacitorHttp, which routes HTTP through the native stack so the
 * eapi requests are not blocked by CORS.
 */
import { installBufferShim } from './shims/buffer';
import { externalInfo, openExternal, pickExternal, resetExternal } from './external-store';
import * as netModule from '../../../electron/netease.cjs';
import * as unblockModule from '../../../electron/unblock.cjs';
import * as unblockMetaModule from '../../../electron/unblock-meta.cjs';

// Injected by vite.config.android.mts from package.json, so a version bump never
// leaves the About screen lying.
const APP_VERSION = import.meta.env.VITE_APP_VERSION || '1.2.1';

type AnyRecord = Record<string, unknown>;

function pick<T>(mod: AnyRecord, name: string): T {
  const direct = (mod as AnyRecord)[name];
  if (direct !== undefined) return direct as T;
  const fallback = (mod as AnyRecord).default as AnyRecord | undefined;
  if (fallback && fallback[name] !== undefined) return fallback[name] as T;
  throw new Error(`bridge: missing export ${name}`);
}

const Netease = pick<new (dir: string) => AnyRecord>(netModule as AnyRecord, 'Netease');
const resolveUnblock = pick<(track: AnyRecord) => Promise<AnyRecord | null>>(
  unblockModule as AnyRecord,
  'resolve'
);
const resolveMeta = pick<(track: AnyRecord) => Promise<AnyRecord | null>>(unblockMetaModule as AnyRecord, 'meta');
const metaByRef = pick<(track: AnyRecord, ref: AnyRecord) => Promise<AnyRecord | null>>(
  unblockMetaModule as AnyRecord,
  'byRef'
);

/**
 * Resolved stream URLs stay valid for ~20 minutes, so a 10 minute memory cache
 * is safe and keeps a re-play from re-querying five quality levels plus four
 * unlock providers. The map is small and evicted oldest-first.
 */
const URL_TTL = 10 * 60 * 1000;
const urlCache = new Map<string, { at: number; value: AnyRecord }>();

function rememberUrl(key: string, value: AnyRecord): void {
  if (urlCache.size >= 160) {
    const oldest = urlCache.keys().next().value;
    if (oldest !== undefined) urlCache.delete(oldest);
  }
  urlCache.set(key, { at: Date.now(), value });
}

function recallUrl(key: string): AnyRecord | null {
  const hit = urlCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > URL_TTL) {
    urlCache.delete(key);
    return null;
  }
  urlCache.delete(key);
  urlCache.set(key, hit);
  return hit.value;
}

export function createBridge() {
  installBufferShim();

  const net: any = new Netease('/data/kumone');
  const unlockRefs = new Map<string, unknown>();
  (window as unknown as { __kumoneNet?: unknown }).__kumoneNet = net;

  // The patched fetch drops a manual `Cookie` header (forbidden header name), so the
  // session has to live in the native cookie jar that OkHttp attaches on its own.
  const nativeJar = () => (window as unknown as { Capacitor?: { Plugins?: AnyRecord } }).Capacitor?.Plugins?.CapacitorCookies as
    | {
        setCookie: (o: { url: string; key: string; value: string }) => Promise<void>;
        deleteCookie: (o: { url: string; key: string }) => Promise<void>;
      }
    | undefined;

  const COOKIE_URL = 'https://music.163.com';
  const SESSION_KEYS = ['MUSIC_U', 'MUSIC_A', '__csrf', '__remember_me', 'NMTID'];

  function syncCookies(): Promise<void> {
    const jar = nativeJar();
    if (!jar) return Promise.resolve();
    const cookies = ((net as unknown as { cookies?: Record<string, string> }).cookies || {});
    return Promise.all(
      Object.entries(cookies).map(([key, value]) =>
        jar.setCookie({ url: COOKIE_URL, key, value: String(value) }).catch(() => {}),
      ),
    ).then(() => undefined);
  }

  function dropSessionCookies() {
    const jar = nativeJar();
    if (!jar) return;
    for (const key of SESSION_KEYS) {
      void jar.deleteCookie({ url: COOKIE_URL, key }).catch(() => {});
    }
  }

  // Persist → jar, so a QR login / logout takes effect on the next request.
  const netMutable = net as unknown as { saveCookies: () => void };
  const persistCookies = netMutable.saveCookies.bind(net);
  netMutable.saveCookies = () => {
    persistCookies();
    void syncCookies();
  };

  let jarReady: Promise<void> = syncCookies();
  (window as unknown as { __kumoneSyncCookies?: () => Promise<void> }).__kumoneSyncCookies = syncCookies;

  const api: Record<string, (...args: any[]) => any> = {
    'qr.key': () => net.qrKey(),
    'qr.check': (key: string) => net.qrCheck(key),
    'auth.account': () => net.account(),
    'auth.logout': async () => {
      const result = await net.logout();
      dropSessionCookies();
      return result;
    },
    'auth.cookie': (raw: string) => {
      (net as any).setCookieString(raw);
      return true;
    },

    'user.playlists': (uid: number) => net.userPlaylists(uid),
    'user.liked': (uid: number) => net.likedIds(uid),
    'user.recent': (limit: number) => net.recent(limit),
    'song.like': (id: number, like: boolean) => net.likeTrack(id, like),

    'home.daily': () => net.dailySongs(),
    'home.personalized': (limit: number) => net.personalized(limit),
    'home.radar': () => net.radar(),
    'home.toplists': () => net.toplists(),
    'home.newAlbums': (limit: number, offset: number) => net.newAlbums(limit, offset),
    'home.topArtists': (limit: number) => net.topArtists(limit),
    'home.fm': () => net.fm(),
    'fm.trash': (id: number) => net.fmTrash(id),

    'explore.playlists': (cat: string, limit: number, offset: number) => net.topPlaylists(cat, limit, offset),

    'playlist.detail': (id: number) => net.playlistDetail(id),
    'playlist.add': (pid: number, ids: number[]) => net.manipulateTracks('add', pid, ids),
    'playlist.del': (pid: number, ids: number[]) => net.manipulateTracks('del', pid, ids),
    'playlist.create': (name: string, priv: boolean) => net.createPlaylist(name, priv),
    'playlist.remove': (id: number) => net.deletePlaylist(id),
    'playlist.subscribe': (id: number, sub: boolean) => net.subscribePlaylist(id, sub),

    'song.url': async (trackOrId: any, level?: string) => {
      const track = trackOrId && typeof trackOrId === 'object' ? trackOrId : null;
      const id = track ? track.id : trackOrId;
      const lv = level || 'exhigh';
      const cacheKey = `${id}|${lv}`;
      const cached = recallUrl(cacheKey);
      if (cached) return cached;

      const order = ['lossless', 'hires', 'exhigh', 'higher', 'standard'];
      const idx = Math.max(0, order.indexOf(lv));
      const hit = await (net as any).playableUrl(id, lv, order.slice(idx + 1));
      if (hit) {
        const value = { ...hit, source: 'netease', label: '网易云' };
        rememberUrl(cacheKey, value);
        return value;
      }
      if (!track) return null;
      const unlocked = await resolveUnblock(track);
      if (!unlocked) return null;
      if (unlocked.ref) {
        unlockRefs.set(String(id), unlocked.ref);
        // A TV session can walk through hundreds of grey tracks; keep the map bounded.
        if (unlockRefs.size > 200) {
          const oldest = unlockRefs.keys().next().value;
          if (oldest !== undefined) unlockRefs.delete(oldest);
        }
      }
      const value = {
        url: unlocked.url,
        br: unlocked.quality || 0,
        size: 0,
        level: 'unlocked',
        type: 'mp3',
        source: unlocked.source,
        label: unlocked.label,
        attempted: unlocked.attempted,
        ref: unlocked.ref || null,
      };
      rememberUrl(cacheKey, value);
      return value;
    },
    'song.lyric': async (trackOrId: any) => {
      const id = trackOrId && typeof trackOrId === 'object' ? trackOrId.id : trackOrId;
      const data = await (net as any).lyric(id);
      const text = data?.lrc?.lyric;
      if (text && text.trim() && !/暂无歌词|纯音乐/.test(text)) return data;
      try {
        let track = trackOrId && typeof trackOrId === 'object' ? trackOrId : null;
        if (!track) {
          const detail = await (net as any).songDetail([id]);
          track = (detail && detail.songs && detail.songs[0]) || null;
        }
        if (track) {
          const cached = unlockRefs.get(String(id)) as AnyRecord | undefined;
          const alt = cached ? await metaByRef(track, cached) : await resolveMeta(track);
          if (alt && alt.lyric) return { lrc: { lyric: alt.lyric }, tlyric: { lyric: '' } };
        }
      } catch {
        /* keep the empty NetEase payload */
      }
      return data;
    },
    'unblock.meta': (track: AnyRecord, ref?: AnyRecord | null) =>
      ref ? metaByRef(track, ref) : resolveMeta(track),
    'song.detail': (ids: number[]) => net.songDetail(ids),
    'song.comments': (id: number, limit: number, offset: number) => net.comments(id, limit, offset),

    'album.detail': (id: number) => net.album(id),
    'artist.detail': (id: number) => net.artist(id),
    'artist.albums': (id: number, limit: number, offset: number) => net.artistAlbums(id, limit, offset),
    'artist.songs': async (id: number, limit?: number) => {
      const data = await (net as any).eapi('/v1/artist/top/song', { id });
      return (data.songs || []).slice(0, limit || 50);
    },
    'artist.sub': (id: number, on: boolean) => (net as any).artistSub(id, on),

    'search.all': (kw: string, type: number, limit: number, offset: number) => net.search(kw, type, limit, offset),
    'search.suggest': (kw: string) => net.searchSuggest(kw),
    'search.default': () => net.searchDefault(),
  };

  // Coalesce identical in-flight calls: the home page asks for the daily list,
  // toplists and new albums in parallel and a route change re-mounts the page,
  // so the same request used to hit the network twice.
  const inflight = new Map<string, Promise<{ ok: boolean; data?: unknown; error?: string; code?: number }>>();

  async function call(method: string, ...args: any[]) {
    const fn = api[method];
    if (!fn) return { ok: false, error: `未知接口 ${method}`, code: -1 };

    let sig = method;
    try {
      sig += `|${JSON.stringify(args)}`;
    } catch {
      sig += `|${Math.random()}`; // circular arguments: never coalesce
    }
    const running = inflight.get(sig);
    if (running) return running;

    const job = (async () => {
      try {
        await jarReady;
        const data = await fn(...args);
        return { ok: true, data: data === undefined ? null : data };
      } catch (err: any) {
        return { ok: false, error: err?.message || '请求失败', code: err?.code ?? -1 };
      }
    })().finally(() => {
      inflight.delete(sig);
    });

    inflight.set(sig, job);
    return job;
  }

  const noop = () => undefined;
  const unsubscribe = () => noop();

  const bridge = {
    call,
    win: {
      minimize: noop,
      maximize: noop,
      close: noop,
      focus: async () => true,
      isMaximized: async () => false,
      onMaximize: unsubscribe,
      dragStart: noop,
      dragEnd: noop,
    },
    lyrics: {
      open: noop,
      close: noop,
      isOpen: async () => false,
      update: noop,
      onData: unsubscribe,
      onClosed: unsubscribe,
      onOpened: unsubscribe,
    },
    player: {
      sync: noop,
      onCommand: unsubscribe,
      onState: unsubscribe,
    },
    shell: {
      openExternal: async (url: string) => {
        window.open(url, '_blank', 'noopener');
        return true;
      },
    },
    app: {
      info: async () => {
        const ext = await externalInfo();
        return {
          version: APP_VERSION,
          platform: 'android',
          dataDir: ext.active ? `U 盘 · ${ext.name || '外置存储'}` : '应用私有存储',
          dataDirCustom: !!ext.active,
          hwAccel: true,
          gpuCrashed: false,
        };
      },
      setNativeTheme: noop,
      setHwAccel: async () => true,
      chooseDataDir: () => pickExternal(),
      resetDataDir: () => resetExternal(),
      openDataDir: () => openExternal(),
      relaunch: async () => false,
    },
    clipboard: {
      read: async () => {
        try {
          return await navigator.clipboard.readText();
        } catch {
          return '';
        }
      },
      write: async (text: string) => {
        try {
          await navigator.clipboard.writeText(text);
          return true;
        } catch {
          return false;
        }
      },
      arm: noop,
      onAction: unsubscribe,
    },
  };

  return bridge;
}

export type KumoneBridge = ReturnType<typeof createBridge>;

/** Installs the bridge unless the Electron preload already provided one. */
export function installBridge(): void {
  const scope = window as unknown as { kumone?: unknown };
  if (!scope.kumone) scope.kumone = createBridge();
}
