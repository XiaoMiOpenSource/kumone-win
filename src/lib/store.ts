import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { api, pic } from './api';
import type { Playlist, Profile, RouteState, Track } from './types';

const audio = new Audio();
audio.preload = 'auto';

/**
 * Where to resume the restored track, in seconds. Set while rehydrating and
 * consumed once the audio element knows its duration.
 */
let resumeAt = 0;

/**
 * Writing the whole player state four times a second (timeupdate) is wasteful on
 * a WebView. Coalesce writes and flush on pagehide.
 */
let persistTimer = 0;
let pendingWrite: { name: string; value: string } | null = null;

const flushPersist = () => {
  if (persistTimer) {
    window.clearTimeout(persistTimer);
    persistTimer = 0;
  }
  if (!pendingWrite) return;
  try {
    window.localStorage.setItem(pendingWrite.name, pendingWrite.value);
  } catch {
    /* quota or private mode: keep playing without persistence */
  }
  pendingWrite = null;
};

const playerStorage = {
  getItem: (name: string) => {
    try {
      return window.localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name: string, value: string) => {
    pendingWrite = { name, value };
    if (persistTimer) return;
    persistTimer = window.setTimeout(flushPersist, 1200);
  },
  removeItem: (name: string) => {
    try {
      window.localStorage.removeItem(name);
    } catch {
      /* ignore */
    }
  },
};

if (typeof window !== 'undefined') window.addEventListener('pagehide', flushPersist);

export type PlayMode = 'order' | 'repeat-all' | 'repeat-one' | 'shuffle';

interface PlayerStore {
  queue: Track[];
  index: number;
  current: Track | null;
  playing: boolean;
  loading: boolean;
  progress: number;
  duration: number;
  volume: number;
  muted: boolean;
  mode: PlayMode;
  level: string;
  /** third-party source that served a grey track, e.g. "酷我音乐" */
  source: string | null;
  /** lyric fetched from the unlocking source, used before NetEase's empty one */
  unlockedLyric: string | null;
  error: string | null;
  fmMode: boolean;

  playNow: (track: Track, queue?: Track[], index?: number) => void;
  playQueue: (queue: Track[], index?: number) => void;
  playFm: (tracks: Track[]) => void;
  playNext: (track: Track) => void;
  toggle: () => void;
  next: (auto?: boolean) => void;
  prev: () => void;
  seek: (seconds: number) => void;
  setVolume: (v: number) => void;
  setMuted: (m: boolean) => void;
  setMode: (m: PlayMode) => void;
  setLevel: (l: string) => void;
  reloadAtLevel: (l: string) => void;
  cycleMode: () => void;
  removeFromQueue: (index: number) => void;
  clearQueue: () => void;
  addToQueue: (tracks: Track[]) => number;
  /** scale the output for a moment (navigation prompts duck the music) */
  duck: (factor: number) => void;
}

function trackMediaMetadata(track: Track | null) {
  if (!track || !('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.name,
      artist: track.artists.map((a) => a.name).join(' / '),
      album: track.album.name,
      artwork: track.picUrl
        ? [{ src: pic(track.picUrl, 512), sizes: '512x512', type: 'image/jpeg' }]
        : [],
    });
  } catch {
    /* media session is optional */
  }
}

/* ── shuffle: Fisher–Yates order, every track once per round ──── */
let shuffleKey = '';
let shuffleOrder: number[] = [];
let shufflePos = 0;

const queueSignature = (queue: Track[]) => `${queue.length}|${queue.map((t) => t.id).join(',')}`;

const buildShuffle = (queue: Track[], current: number, pinCurrent: boolean) => {
  const order = queue.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = order[i];
    order[i] = order[j];
    order[j] = tmp;
  }
  if (pinCurrent) {
    const at = order.indexOf(current);
    if (at > 0) {
      order.splice(at, 1);
      order.unshift(current);
    }
  }
  shuffleKey = queueSignature(queue);
  shuffleOrder = order;
  shufflePos = 0;
};

/** advance the shuffled cursor; wraps into a fresh round without repeating the last track */
const shuffleStep = (queue: Track[], current: number, dir: 1 | -1) => {
  if (queueSignature(queue) !== shuffleKey || !shuffleOrder.length) buildShuffle(queue, current, true);
  if (queue.length <= 1) return current;
  if (dir === 1) {
    if (shufflePos + 1 >= shuffleOrder.length) {
      const last = shuffleOrder[shuffleOrder.length - 1];
      buildShuffle(queue, current, false);
      if (shuffleOrder[0] === last) {
        const swapAt = 1 + Math.floor(Math.random() * (shuffleOrder.length - 1));
        const tmp = shuffleOrder[0];
        shuffleOrder[0] = shuffleOrder[swapAt];
        shuffleOrder[swapAt] = tmp;
      }
      shufflePos = 0;
    } else {
      shufflePos += 1;
    }
  } else {
    shufflePos = Math.max(0, shufflePos - 1);
  }
  return shuffleOrder[shufflePos];
};

const syncShufflePos = (index: number) => {
  const at = shuffleOrder.indexOf(index);
  if (at >= 0) shufflePos = at;
};

export const usePlayer = create<PlayerStore>()(
  persist(
    (set, get) => {
      /** consecutive failures, so a dead playlist cannot spin forever */
      let failStreak = 0;

      const stopAudio = () => {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      };

      const reportUnavailable = (message: string) => {
        stopAudio();
        set({ loading: false, playing: false, error: message });
        if (failStreak === 0) useUi.getState().notify(message);
        if (get().queue.length > 1 && failStreak < 3) {
          failStreak += 1;
          window.setTimeout(() => {
            if (get().error) get().next(true);
          }, 450);
        } else {
          failStreak = 0;
        }
      };

      const loadCurrent = async (track: Track) => {
        set({
          current: track,
          loading: true,
          error: null,
          progress: 0,
          duration: (track.duration || 0) / 1000,
          source: null,
          unlockedLyric: null,
        });
        trackMediaMetadata(track);
        try {
          const data = await api.songUrl(track, get().level);
          if (!data || !data.url) {
            reportUnavailable('该歌曲暂时没有可用音源，试试登录或换一首');
            return;
          }
          set({
            source: data.source && data.source !== 'netease' ? data.label || data.source : null,
          });
          if (data.source && data.source !== 'netease') {
            // the grey track has no cover on NetEase; borrow it from the source
            void api
              .unblockMeta(track, data.ref)
              .then((alt) => {
                if (!alt) return;
                const now = get().current;
                if (!now || now.id !== track.id) return;
                set({
                  unlockedLyric: alt.lyric || null,
                  current: alt.pic && !now.picUrl ? { ...now, picUrl: alt.pic } : now,
                });
              })
              .catch(() => {});
          }
          audio.src = data.url;
          audio.currentTime = 0;
          const resume = resumeAt;
          resumeAt = 0;
          if (resume > 1) {
            audio.addEventListener(
              'loadedmetadata',
              () => {
                const dur = audio.duration;
                const at = Number.isFinite(dur) && dur > 0 ? Math.min(resume, dur - 1) : resume;
                if (at > 0) {
                  try {
                    audio.currentTime = at;
                    set({ progress: at });
                  } catch {
                    /* seek rejected before the media is ready */
                  }
                }
              },
              { once: true }
            );
          }
          await audio.play();
        } catch (e: any) {
          reportUnavailable(e?.message || '播放失败');
        }
      };

      /** private FM keeps itself fed instead of stopping at the end of the list */
      const extendFm = async () => {
        try {
          const more = await api.fm();
          const current = get().queue;
          const fresh = more.filter((t) => !current.some((q) => q.id === t.id));
          if (fresh.length) {
            shuffleKey = '';
            set({ queue: [...get().queue, ...fresh] });
            return true;
          }
        } catch {
          /* FM needs a session */
        }
        return false;
      };

      const goTo = (index: number, auto = false) => {
        const { queue, mode } = get();
        if (!queue.length) return;
        if (mode === 'repeat-one' && auto) {
          audio.currentTime = 0;
          void audio.play();
          return;
        }
        const nextIndex = (index + queue.length) % queue.length;
        set({ index: nextIndex });
        if (get().mode === 'shuffle') syncShufflePos(nextIndex);
        void loadCurrent(queue[nextIndex]);
      };

      audio.addEventListener('timeupdate', () => {
        if (!Number.isNaN(audio.currentTime)) set({ progress: audio.currentTime });
      });
      audio.addEventListener('durationchange', () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) set({ duration: audio.duration });
      });
      audio.addEventListener('playing', () => {
        failStreak = 0;
        set({ playing: true, loading: false, error: null });
      });
      audio.addEventListener('waiting', () => set({ loading: true }));
      audio.addEventListener('pause', () => set({ playing: false }));
      audio.addEventListener('error', () => {
        if (!audio.getAttribute('src')) return;
        reportUnavailable('音频加载失败，正在尝试下一首');
      });
      audio.addEventListener('ended', () => {
        const { index, queue, mode } = get();
        if (mode === 'repeat-one') {
          audio.currentTime = 0;
          void audio.play();
          return;
        }
        if (get().fmMode && index >= queue.length - 1) {
          void extendFm().then((ok) => {
            if (ok) goTo(get().index + 1, true);
          });
          return;
        }
        if (index >= queue.length - 1 && mode === 'order') {
          set({ playing: false, progress: 0 });
          return;
        }
        if (mode === 'shuffle') {
          goTo(shuffleStep(queue, index, 1), true);
          return;
        }
        goTo(index + 1, true);
      });

      if ('mediaSession' in navigator) {
        navigator.mediaSession.setActionHandler('play', () => void audio.play());
        navigator.mediaSession.setActionHandler('pause', () => audio.pause());
        navigator.mediaSession.setActionHandler('nexttrack', () => get().next());
        navigator.mediaSession.setActionHandler('previoustrack', () => get().prev());
        navigator.mediaSession.setActionHandler('seekto', (d) => {
          if (typeof d.seekTime === 'number') get().seek(d.seekTime);
        });
      }

      return {
        queue: [],
        index: -1,
        current: null,
        playing: false,
        loading: false,
        progress: 0,
        duration: 0,
        volume: 0.72,
        muted: false,
        mode: 'repeat-all',
        level: 'exhigh',
        source: null,
        unlockedLyric: null,
        error: null,
        fmMode: false,

        playNow: (track, queue, index) => {
          let q = queue && queue.length ? queue : [track];
          let i = typeof index === 'number' ? index : q.findIndex((t) => t.id === track.id);
          if (i < 0 || i >= q.length) {
            q = [track];
            i = 0;
          }
          shuffleKey = '';
          set({ queue: q, index: i, fmMode: false });
          void loadCurrent(q[i]);
        },
        playQueue: (queue, index = 0) => {
          if (!queue.length) return;
          const i = Math.min(Math.max(0, index), queue.length - 1);
          shuffleKey = '';
          set({ queue, index: i, fmMode: false });
          void loadCurrent(queue[i]);
        },
        playFm: (tracks) => {
          if (!tracks.length) return;
          shuffleKey = '';
          set({ queue: tracks, index: 0, fmMode: true });
          void loadCurrent(tracks[0]);
        },
        playNext: (track) => {
          const { queue, index } = get();
          const playing = queue[index];
          const filtered = queue.filter((t) => t.id !== track.id);
          if (!filtered.length) {
            get().playNow(track, [track], 0);
            return;
          }
          let newIndex = playing ? filtered.findIndex((t) => t.id === playing.id) : index;
          if (newIndex < 0) newIndex = 0;
          const at = Math.min(newIndex + 1, filtered.length);
          shuffleKey = '';
          set({ queue: [...filtered.slice(0, at), track, ...filtered.slice(at)], index: newIndex });
        },
        toggle: () => {
          const { current, queue, index } = get();
          if (!current) return;
          if (!audio.getAttribute('src') || audio.error) {
            void loadCurrent(queue[index] || current);
            return;
          }
          if (audio.paused) {
            void audio.play().catch(() => {
              void loadCurrent(queue[index] || current);
            });
          } else {
            audio.pause();
          }
        },
        next: (auto = false) => {
          const { index, queue, mode, fmMode } = get();
          if (!queue.length) return;
          if (fmMode && index >= queue.length - 1) {
            void extendFm().then((ok) => {
              if (ok) goTo(get().index + 1, auto);
            });
            return;
          }
          if (mode === 'shuffle') {
            goTo(shuffleStep(queue, index, 1), auto);
            return;
          }
          if (index >= queue.length - 1 && mode === 'order' && !auto) return;
          goTo(index + 1, auto);
        },
        prev: () => {
          const { index, queue, mode } = get();
          if (!queue.length) return;
          if (audio.currentTime > 4) {
            get().seek(0);
            return;
          }
          if (mode === 'shuffle') {
            goTo(shuffleStep(queue, index, -1));
            return;
          }
          goTo(index - 1);
        },
        seek: (seconds) => {
          if (!Number.isFinite(seconds)) return;
          audio.currentTime = seconds;
          set({ progress: seconds });
        },
        setVolume: (v) => {
          const vol = Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));
          audio.volume = vol;
          if (vol > 0 && audio.muted) audio.muted = false;
          set({ volume: vol, muted: vol === 0 });
        },
        setMuted: (m) => {
          if (!m && audio.volume === 0) {
            const vol = get().volume > 0 ? get().volume : 0.72;
            audio.volume = vol;
            set({ muted: false, volume: vol });
            return;
          }
          audio.muted = m;
          set({ muted: m });
        },
        setMode: (m) => set({ mode: m }),
        setLevel: (l) => set({ level: l }),
        reloadAtLevel: (l) => {
          const { current, progress, playing } = get();
          set({ level: l });
          if (!current) return;
          const at = progress;
          const wasPlaying = playing;
          audio.pause();
          audio.removeAttribute('src');
          audio.load();
          failStreak = 0;
          set({ loading: true, error: null });
          void (async () => {
            try {
              const data = await api.songUrl(current, l);
              if (!data || !data.url) {
                reportUnavailable('该歌曲暂时没有可用音源，试试登录或换一首');
                return;
              }
              set({
                source: data.source && data.source !== 'netease' ? data.label || data.source : null,
              });
              audio.src = data.url;
              const resume = () => {
                try {
                  const dur = audio.duration || 0;
                  if (dur > 1) audio.currentTime = Math.min(at, dur - 1);
                } catch {
                  /* metadata may not be seekable yet */
                }
                if (wasPlaying) void audio.play().catch(() => {});
                else set({ playing: false });
              };
              if (audio.readyState >= 1) resume();
              else audio.addEventListener('loadedmetadata', resume, { once: true });
            } catch (e: any) {
              reportUnavailable(e?.message || '播放失败');
            }
          })();
        },
        cycleMode: () => {
          const order: PlayMode[] = ['repeat-all', 'repeat-one', 'shuffle', 'order'];
          const current = order[(order.indexOf(get().mode) + 1) % order.length];
          set({ mode: current });
        },
        removeFromQueue: (i) => {
          const { queue, index } = get();
          if (i < 0 || i >= queue.length) return;
          const nextQueue = queue.filter((_, idx) => idx !== i);
          if (!nextQueue.length) {
            stopAudio();
            set({
              queue: [],
              index: -1,
              current: null,
              playing: false,
              loading: false,
              progress: 0,
              duration: 0,
              error: null,
              fmMode: false,
            });
            return;
          }
          if (i < index) {
            shuffleKey = '';
            set({ queue: nextQueue, index: index - 1 });
            return;
          }
          if (i > index) {
            shuffleKey = '';
            set({ queue: nextQueue });
            return;
          }
          const nextIndex = Math.min(index, nextQueue.length - 1);
          shuffleKey = '';
          set({ queue: nextQueue, index: nextIndex });
          void loadCurrent(nextQueue[nextIndex]);
        },
        clearQueue: () => {
          stopAudio();
          shuffleKey = '';
          set({
            queue: [],
            index: -1,
            current: null,
            playing: false,
            loading: false,
            progress: 0,
            duration: 0,
            error: null,
            fmMode: false,
          });
        },
        addToQueue: (tracks) => {
          const { queue } = get();
          const added = tracks.filter((t) => !queue.some((q) => q.id === t.id));
          if (added.length) {
            shuffleKey = '';
            set({ queue: [...queue, ...added] });
          }
          return added.length;
        },
        duck: (factor) => {
          const { volume, muted } = get();
          const f = Number.isFinite(factor) ? Math.max(0, Math.min(1, factor)) : 1;
          audio.volume = muted ? 0 : Math.max(0, Math.min(1, volume * f));
        },
      };
    },
    {
      name: 'kumone.player',
      storage: createJSONStorage(() => playerStorage),
      // Restore the queue and where the listener left off, but never start audio on
      // boot: a head unit that starts singing the moment it powers up is hostile.
      merge: (persisted, current) => {
        const saved = (persisted || {}) as Partial<PlayerStore>;
        const mode = saved.mode;
        const level = saved.level;
        const raw = Array.isArray(saved.queue) ? (saved.queue as unknown[]) : [];
        const queue: Track[] = raw
          .filter(
            (item): item is Track =>
              !!item &&
              typeof item === 'object' &&
              typeof (item as Track).id === 'number' &&
              typeof (item as Track).name === 'string'
          )
          .slice(0, 300)
          .map((t) => ({
            ...t,
            artists: Array.isArray(t.artists) ? t.artists : [],
            album: t.album || { id: 0, name: '', picUrl: '' },
          }));
        const savedIndex = Number.isInteger(saved.index) ? (saved.index as number) : -1;
        const index = queue.length && savedIndex >= 0 ? Math.max(0, Math.min(queue.length - 1, savedIndex)) : -1;
        const savedProgress = Number.isFinite(saved.progress) ? (saved.progress as number) : 0;
        resumeAt = index >= 0 ? Math.max(0, Math.min(savedProgress, 6 * 3600)) : 0;
        const restored = index >= 0 ? queue[index] : null;
        return {
          ...current,
          queue,
          index,
          current: restored,
          progress: resumeAt,
          duration: restored ? (restored.duration || 0) / 1000 : 0,
          playing: false,
          loading: false,
          error: null,
          source: null,
          unlockedLyric: null,
          volume: Number.isFinite(saved.volume) ? Math.min(1, Math.max(0, saved.volume as number)) : current.volume,
          muted: typeof saved.muted === 'boolean' ? saved.muted : current.muted,
          mode:
            mode === 'order' || mode === 'repeat-all' || mode === 'repeat-one' || mode === 'shuffle'
              ? mode
              : current.mode,
          level:
            level === 'standard' ||
            level === 'higher' ||
            level === 'exhigh' ||
            level === 'lossless' ||
            level === 'hires' ||
            level === 'sky'
              ? level
              : current.level,
        };
      },
      partialize: (s) => ({
        volume: s.volume,
        muted: s.muted,
        mode: s.mode,
        level: s.level,
        // Keep the head of the queue so `index` stays valid; long queues are rare.
        queue: s.queue.slice(0, 300),
        index: s.index >= 0 && s.index < 300 ? s.index : -1,
        progress: Math.max(0, Math.floor(s.progress)),
      }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          audio.volume = Math.min(1, Math.max(0, Number.isFinite(state.volume) ? state.volume : 0.72));
          audio.muted = state.muted;
        }
      },
    }
  )
);

interface LibraryStore {
  profile: Profile | null;
  playlists: Playlist[];
  likedIds: number[];
  loginOpen: boolean;
  loading: boolean;
  setLoginOpen: (open: boolean) => void;
  refreshAccount: () => Promise<void>;
  refreshLibrary: () => Promise<void>;
  toggleLike: (id: number) => Promise<boolean>;
  logout: () => Promise<void>;
}

export const useLibrary = create<LibraryStore>((set, get) => ({
  profile: null,
  playlists: [],
  likedIds: [],
  loginOpen: false,
  loading: false,
  setLoginOpen: (open) => set({ loginOpen: open }),
  refreshAccount: async () => {
    try {
      const profile = await api.account();
      set({ profile });
      if (profile) await get().refreshLibrary();
    } catch {
      set({ profile: null });
    }
  },
  refreshLibrary: async () => {
    const profile = get().profile;
    if (!profile) return;
    set({ loading: true });
    try {
      const [playlists, liked] = await Promise.all([api.userPlaylists(profile.userId), api.likedIds(profile.userId)]);
      set({ playlists, likedIds: liked || [], loading: false });
    } catch {
      set({ loading: false });
    }
  },
  toggleLike: async (id) => {
    const liked = get().likedIds.includes(id);
    set((s) => ({ likedIds: liked ? s.likedIds.filter((x) => x !== id) : [id, ...s.likedIds] }));
    try {
      await api.like(id, !liked);
      return true;
    } catch (e: any) {
      set((s) => ({ likedIds: liked ? [id, ...s.likedIds] : s.likedIds.filter((x) => x !== id) }));
      useUi.getState().notify(e?.message || '操作失败');
      return false;
    }
  },
  logout: async () => {
    try {
      await api.logout();
    } catch {
      /* 本地照常登出 */
    }
    set({ profile: null, playlists: [], likedIds: [] });
  },
}));

interface NavStore {
  route: RouteState;
  history: RouteState[];
  pointer: number;
  push: (route: RouteState) => void;
  back: () => void;
  forward: () => void;
  reset: (route: RouteState) => void;
  canBack: boolean;
  canForward: boolean;
}

const HOME: RouteState = { name: 'home' };

export const useNav = create<NavStore>((set, get) => ({
  route: HOME,
  history: [HOME],
  pointer: 0,
  canBack: false,
  canForward: false,
  push: (route) => {
    const { history, pointer, route: current } = get();
    if (
      current.name === route.name &&
      current.id === route.id &&
      current.query === route.query &&
      current.title === route.title
    ) {
      return;
    }
    const trimmed = history.slice(0, pointer + 1);
    const next = [...trimmed, route].slice(-60);
    set({ route, history: next, pointer: next.length - 1, canBack: next.length > 1, canForward: false });
  },
  back: () => {
    const { history, pointer } = get();
    if (pointer <= 0) return;
    const p = pointer - 1;
    set({ route: history[p], pointer: p, canBack: p > 0, canForward: true });
  },
  forward: () => {
    const { history, pointer } = get();
    if (pointer >= history.length - 1) return;
    const p = pointer + 1;
    set({ route: history[p], pointer: p, canBack: true, canForward: p < history.length - 1 });
  },
  reset: (route) => set({ route, history: [route], pointer: 0, canBack: false, canForward: false }),
}));

interface UiStore {
  theme: 'dark' | 'light' | 'system';
  immersive: boolean;
  queueOpen: boolean;
  desktopLyrics: boolean;
  toast: { id: number; text: string } | null;
  setTheme: (t: 'dark' | 'light' | 'system') => void;
  setImmersive: (v: boolean) => void;
  setQueueOpen: (v: boolean) => void;
  setDesktopLyrics: (v: boolean) => void;
  notify: (text: string) => void;
}

let toastSeq = 0;

export const useUi = create<UiStore>((set) => ({
  theme: 'dark',
  immersive: false,
  queueOpen: false,
  desktopLyrics: false,
  toast: null,
  setTheme: (theme) => {
    set({ theme });
    const resolved = theme === 'system' ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : theme;
    document.documentElement.dataset.theme = resolved;
    void window.kumone?.app.setNativeTheme(theme);
  },
  setImmersive: (immersive) => set({ immersive }),
  setQueueOpen: (queueOpen) => set({ queueOpen }),
  setDesktopLyrics: (desktopLyrics) => set({ desktopLyrics }),
  notify: (text) => {
    toastSeq += 1;
    const id = toastSeq;
    set({ toast: { id, text } });
    window.setTimeout(() => {
      set((s) => (s.toast?.id === id ? { toast: null } : s));
    }, 2400);
  },
}));

if (typeof window !== 'undefined') {
  (window as any).__kumone = { usePlayer, useUi, useLibrary, useNav };
}
