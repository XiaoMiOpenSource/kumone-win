import type { Album, Artist, LyricData, LyricLine, Playlist, Profile, Track } from './types';

/** Identifies the third-party record that served a grey track's audio. */
export type UnlockRef = {
  source: string;
  rid?: string;
  hash?: string;
  mid?: string;
  albumMid?: string;
};

export class ApiError extends Error {
  code?: number;
  constructor(message: string, code?: number) {
    super(message);
    this.code = code;
  }
}

export async function call<T>(method: string, ...args: unknown[]): Promise<T> {
  if (!window.kumone?.call) throw new ApiError('桌面桥接未就绪，请通过 Kumone 客户端启动');
  const res = await window.kumone.call(method, ...args);
  if (!res || !res.ok) throw new ApiError(res?.error || '网络请求失败', res?.code);
  return res.data as T;
}

export function pic(url?: string, size = 400): string {
  if (!url) return '';
  let u = url.replace(/^http:\/\//, 'https://');
  if (u.includes('?')) return `${u}&param=${size}y${size}`;
  return `${u}?param=${size}y${size}`;
}

export function normalizeTrack(raw: any): Track {
  const ar = raw?.ar || raw?.artists || [];
  const al = raw?.al || raw?.album || {};
  return {
    id: raw?.id ?? 0,
    name: raw?.name ?? '未知歌曲',
    artists: (ar || []).map((a: any) => ({ id: a.id, name: a.name || '' })),
    album: { id: al.id, name: al.name || '', picUrl: al.picUrl || raw?.picUrl },
    duration: raw?.dt ?? raw?.duration ?? 0,
    picUrl: raw?.picUrl || al.picUrl,
    fee: raw?.fee,
    noCopyright: raw?.noCopyright,
  };
}

export function normalizePlaylist(raw: any): Playlist {
  return {
    id: raw.id,
    name: raw.name,
    coverImgUrl: raw.coverImgUrl || raw.picUrl || '',
    playCount: raw.playCount ?? raw.playcount,
    trackCount: raw.trackCount ?? raw.trackcount ?? 0,
    description: raw.description,
    creator: raw.creator
      ? { nickname: raw.creator.nickname, avatarUrl: raw.creator.avatarUrl, userId: raw.creator.userId }
      : undefined,
    subscribed: raw.subscribed,
    updateTime: raw.updateTime,
  };
}

export function normalizeAlbum(raw: any): Album {
  return {
    id: raw.id,
    name: raw.name,
    picUrl: raw.picUrl || '',
    artists: (raw.artists || []).map((a: any) => ({ id: a.id, name: a.name })),
    publishTime: raw.publishTime,
    size: raw.size,
    description: raw.description || raw.briefDesc,
  };
}

export function normalizeArtist(raw: any): Artist {
  return {
    id: raw.id,
    name: raw.name,
    picUrl: raw.picUrl || raw.img1v1Url || raw.avatar,
    albumSize: raw.albumSize,
    fansCount: raw.fansCount ?? raw.fans,
    briefDesc: raw.briefDesc,
  };
}

export const api = {
  async account(): Promise<Profile | null> {
    const p: any = await call('auth.account');
    if (!p) return null;
    return {
      userId: p.userId,
      nickname: p.nickname,
      avatarUrl: p.avatarUrl,
      signature: p.signature,
      vipType: p.vipType,
    };
  },
  qrKey: () => call<{ key: string; url: string }>('qr.key'),
  qrCheck: (key: string) => call<{ code: number; message: string; loggedIn: boolean }>('qr.check', key),
  logout: () => call('auth.logout'),

  daily: async () => (await call<any[]>('home.daily')).map(normalizeTrack),
  personalized: async (limit = 30) => (await call<any[]>('home.personalized', limit)).map(normalizePlaylist),
  radar: async () => (await call<any[]>('home.radar')).map(normalizePlaylist),
  toplists: async () => (await call<any[]>('home.toplists')).map(normalizePlaylist),
  newAlbums: async (limit = 30, offset = 0) => (await call<any[]>('home.newAlbums', limit, offset)).map(normalizeAlbum),
  topArtists: async (limit = 30) => (await call<any[]>('home.topArtists', limit)).map(normalizeArtist),
  fm: async () => (await call<any[]>('home.fm')).map(normalizeTrack),
  fmTrash: (id: number) => call('fm.trash', id),

  explore: async (cat: string, limit = 60, offset = 0) =>
    (await call<any[]>('explore.playlists', cat, limit, offset)).map(normalizePlaylist),

  userPlaylists: async (uid: number) => (await call<any[]>('user.playlists', uid)).map(normalizePlaylist),
  likedIds: (uid: number) => call<number[]>('user.liked', uid),
  recent: async (limit = 200) => (await call<any[]>('user.recent', limit)).map(normalizeTrack),
  like: (id: number, like: boolean) => call('song.like', id, like),

  playlist: (id: number) => call<any>('playlist.detail', id),
  playlistAdd: (pid: number, ids: number[]) => call('playlist.add', pid, ids),
  playlistDel: (pid: number, ids: number[]) => call('playlist.del', pid, ids),
  playlistCreate: (name: string, priv = false) => call<number>('playlist.create', name, priv),
  playlistRemove: (id: number) => call('playlist.remove', id),
  playlistSubscribe: (id: number, sub: boolean) => call('playlist.subscribe', id, sub),

  songUrl: (track: Track | number, level: string) =>
    call<{
      url: string;
      br: number;
      size: number;
      level: string;
      type: string;
      source?: string;
      label?: string;
      attempted?: string[];
      ref?: UnlockRef | null;
    } | null>('song.url', track, level),
  lyric: (track: Track | number) => call<any>('song.lyric', track),
  unblockMeta: (track: Track, ref?: UnlockRef | null) =>
    call<{ pic?: string; lyric?: string; source?: string } | null>('unblock.meta', track, ref),
  songDetail: async (ids: number[]) => (await call<any>('song.detail', ids)).songs.map(normalizeTrack),
  comments: (id: number, limit = 20, offset = 0) => call<any>('song.comments', id, limit, offset),

  album: (id: number) => call<any>('album.detail', id),
  artist: (id: number) => call<any>('artist.detail', id),
  artistAlbums: (id: number, limit = 100, offset = 0) => call<any>('artist.albums', id, limit, offset),
  artistSongs: async (id: number, limit = 50) => (await call<any[]>('artist.songs', id, limit)).map(normalizeTrack),
  artistSub: (id: number, on: boolean) => call<any>('artist.sub', id, on),

  search: (kw: string, type = 1, limit = 30, offset = 0) => call<any>('search.all', kw, type, limit, offset),
  suggest: (kw: string) => call<any>('search.suggest', kw),
  defaultKeyword: () => call<string>('search.default'),
};

const TIME_TAG = /\[(\d{1,2}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;

function parseLrc(text: string): { time: number; text: string }[] {
  if (!text) return [];
  const out: { time: number; text: string }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const tags = [...raw.matchAll(TIME_TAG)];
    if (!tags.length) continue;
    const content = raw.replace(TIME_TAG, '').trim();
    if (!content) continue;
    for (const tag of tags) {
      const min = Number(tag[1]);
      const sec = Number(tag[2]);
      const frac = tag[3] ? Number(tag[3].padEnd(3, '0')) / 1000 : 0;
      out.push({ time: min * 60 + sec + frac, text: content });
    }
  }
  return out.sort((a, b) => a.time - b.time);
}

export function parseLyrics(raw: any): LyricData {
  const lrc = parseLrc(raw?.lrc?.lyric || '');
  const trans = parseLrc(raw?.tlyric?.lyric || '');
  const lines: LyricLine[] = lrc.map((l) => ({ ...l }));
  for (const line of lines) {
    const match = trans.find((t) => Math.abs(t.time - line.time) < 0.35);
    if (match) line.translation = match.text;
  }
  return { lines, tlyric: trans, pure: lrc.map((l) => l.text).join('\n') };
}

export const QUALITY_LABEL: Record<string, string> = {
  standard: '标准',
  higher: '较高',
  exhigh: '极高',
  lossless: '无损',
  hires: 'Hi-Res',
};
