import React from 'react';
import { Play, Shuffle, ListPlus } from 'lucide-react';
import { api, pic, normalizeTrack } from '../lib/api';
import { useAsync } from '../lib/hooks';
import { usePlayer, useUi } from '../lib/store';
import { TrackList } from '../components/TrackList';
import { LoadingBlock, Empty } from '../components/ui';
import { shufflePlay } from '../lib/actions';

export function AlbumPage({ id }: { id: number }) {
  const { data, loading, error } = useAsync(() => api.album(id), [id]);
  const playQueue = usePlayer((s) => s.playQueue);
  const notify = useUi((s) => s.notify);

  const album = data?.album;
  const tracks = React.useMemo(
    () => (data?.songs || []).map(normalizeTrack).filter((t: any) => t.id),
    [data]
  );

  if (loading && !album) return <LoadingBlock label="正在载入专辑" />;
  if (error) return <Empty>{error}</Empty>;
  if (!album) return <Empty>专辑不存在</Empty>;

  return (
    <div className="page wide">
      <div className="detail-hero">
        <div className="hero-bg" style={{ backgroundImage: `url(${pic(album.picUrl, 800)})` }} />
        <div className="hero-fade" />
        <img className="detail-cover" src={pic(album.picUrl, 600)} alt="" decoding="async" />
        <div className="detail-meta">
          <div className="detail-kind">专辑</div>
          <div className="detail-title">{album.name}</div>
          <div className="detail-by">
            <span>{album.artists?.map((a: any) => a.name).join(' / ')}</span>
            {album.publishTime ? (
              <>
                <span>·</span>
                <span>{new Date(album.publishTime).toLocaleDateString('zh-CN')}</span>
              </>
            ) : null}
            <span>·</span>
            <span>{tracks.length} 首</span>
          </div>
          <div className="detail-actions">
            <button className="btn primary" onClick={() => playQueue(tracks, 0)} disabled={!tracks.length}>
              <Play size={13} fill="currentColor" strokeWidth={0} />
              播放
            </button>
            <button className="btn" onClick={() => shufflePlay(tracks)} disabled={!tracks.length}>
              <Shuffle size={13} />
              随机
            </button>
            <button
              className="btn ghost"
              onClick={() => {
                const added = usePlayer.getState().addToQueue(tracks);
                notify(added ? `已加入 ${added} 首` : '这些歌已经在队列里了');
              }}
            >
              <ListPlus size={14} />
              加入队列
            </button>
          </div>
        </div>
      </div>

      <div className="detail-body">
        {album.description && <div className="desc">{album.description.replace(/\s+/g, ' ').trim()}</div>}
        <TrackList tracks={tracks} onPlay={(i) => playQueue(tracks, i)} showAlbum={false} />
      </div>
    </div>
  );
}
