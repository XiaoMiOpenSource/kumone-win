export interface ArtistRef {
  id?: number;
  name: string;
}

export interface AlbumRef {
  id?: number;
  name: string;
  picUrl?: string;
}

export interface Track {
  id: number;
  name: string;
  artists: ArtistRef[];
  album: AlbumRef;
  duration: number;
  picUrl?: string;
  fee?: number;
  noCopyright?: boolean;
  mark?: number;
}

export interface Playlist {
  id: number;
  name: string;
  coverImgUrl: string;
  playCount?: number;
  trackCount?: number;
  description?: string;
  creator?: { nickname: string; avatarUrl?: string; userId?: number };
  subscribed?: boolean;
  updateTime?: number;
}

export interface Album {
  id: number;
  name: string;
  picUrl: string;
  artists: ArtistRef[];
  publishTime?: number;
  size?: number;
  description?: string;
}

export interface Artist {
  id: number;
  name: string;
  picUrl?: string;
  albumSize?: number;
  fansCount?: number;
  briefDesc?: string;
}

export interface Profile {
  userId: number;
  nickname: string;
  avatarUrl: string;
  signature?: string;
  vipType?: number;
}

export interface LyricLine {
  time: number;
  text: string;
  translation?: string;
}

export interface LyricData {
  lines: LyricLine[];
  tlyric: { time: number; text: string }[];
  pure: string;
}

export interface RouteState {
  name: 'home' | 'explore' | 'search' | 'library' | 'settings' | 'playlist' | 'album' | 'artist';
  id?: number;
  title?: string;
  query?: string;
}
