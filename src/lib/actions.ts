import { api, normalizeTrack } from './api';
import { usePlayer, useUi } from './store';
import type { Track } from './types';

function notify(text: string) {
  useUi.getState().notify(text);
}

export async function playPlaylist(id: number, startIndex = 0) {
  try {
    const data = await api.playlist(id);
    const tracks: Track[] = (data?.playlist?.tracks || []).map(normalizeTrack).filter((t: Track) => t.id);
    if (!tracks.length) {
      notify('这个歌单里还没有可播放的歌曲');
      return;
    }
    usePlayer.getState().playQueue(tracks, Math.min(startIndex, tracks.length - 1));
  } catch (e: any) {
    notify(e?.message || '歌单加载失败');
  }
}

export async function playAlbum(id: number, startIndex = 0) {
  try {
    const data = await api.album(id);
    const tracks: Track[] = (data?.songs || []).map(normalizeTrack);
    if (!tracks.length) {
      notify('专辑内没有歌曲');
      return;
    }
    usePlayer.getState().playQueue(tracks, startIndex);
  } catch (e: any) {
    notify(e?.message || '专辑加载失败');
  }
}

export async function playArtist(id: number) {
  try {
    const tracks = await api.artistSongs(id, 50);
    if (!tracks.length) {
      notify('没有找到热门歌曲');
      return;
    }
    usePlayer.getState().playQueue(tracks, 0);
  } catch (e: any) {
    notify(e?.message || '歌手歌曲加载失败');
  }
}

export function shufflePlay(tracks: Track[]) {
  if (!tracks.length) return;
  const copy = [...tracks];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  usePlayer.getState().playQueue(copy, 0);
}
