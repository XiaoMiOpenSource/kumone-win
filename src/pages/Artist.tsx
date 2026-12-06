import React from 'react';
import { Play, Shuffle, UserPlus } from 'lucide-react';
import { api, pic, normalizeTrack } from '../lib/api';
import { useAsync } from '../lib/hooks';
import { usePlayer, useNav, useUi, useLibrary } from '../lib/store';
import { TrackList } from '../components/TrackList';
import { LoadingBlock, Empty, Card, CardSkeleton } from '../components/ui';
import { playCount } from '../lib/format';
import { shufflePlay } from '../lib/actions';

export function ArtistPage({ id }: { id: number }) {
  const { data, loading, error } = useAsync(() => api.artist(id), [id]);
  const albums = useAsync(() => api.artistAlbums(id, 40, 0), [id]);
  const playQueue = usePlayer((s) => s.playQueue);
  const push = useNav((s) => s.push);
  const notify = useUi((s) => s.notify);
  const profile = useLibrary((s) => s.profile);
  const setLoginOpen = useLibrary((s) => s.setLoginOpen);
  const [followed, setFollowed] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  const artist = data?.artist;
  const tracks = React.useMemo(
    () => (data?.hotSongs || []).map(normalizeTrack).filter((t: any) => t.id),
    [data]
  );
  const albumList = albums.data?.hotAlbums || [];

  if (loading && !artist) return <LoadingBlock label="正在载入歌手" />;
  if (error) return <Empty>{error}</Empty>;
  if (!artist) return <Empty>歌手不存在</Empty>;

  return (
    <div className="page wide">
      <div className="detail-hero" style={{ alignItems: 'center' }}>
        <div className="hero-bg" style={{ backgroundImage: `url(${pic((artist as any).img1v1Url || artist.picUrl, 800)})` }} />
        <div className="hero-fade" />
        <img
          className="detail-cover"
          style={{ borderRadius: '50%' }}
          src={pic((artist as any).img1v1Url || artist.picUrl, 600)}
          alt=""
        />
        <div className="detail-meta">
          <div className="detail-kind">歌手</div>
          <div className="detail-title">{artist.name}</div>
          <div className="detail-by">
            {artist.fansCount != null && <span>{playCount(artist.fansCount)} 粉丝</span>}
            {artist.albumSize != null && (
              <>
                <span>·</span>
                <span>{artist.albumSize} 张专辑</span>
              </>
            )}
          </div>
          <div className="detail-actions">
            <button className="btn primary" onClick={() => playQueue(tracks, 0)} disabled={!tracks.length}>
              <Play size={13} fill="currentColor" strokeWidth={0} />
              播放热门
            </button>
            <button className="btn" onClick={() => shufflePlay(tracks)} disabled={!tracks.length}>
              <Shuffle size={13} />
              随机
            </button>
            <button
              className="btn ghost"
              disabled={busy}
              onClick={async () => {
                if (!profile) {
                  setLoginOpen(true);
                  return;
                }
                setBusy(true);
                try {
                  await api.artistSub(artist.id, !followed);
                  setFollowed(!followed);
                  notify(followed ? `已取消关注 ${artist.name}` : `已关注 ${artist.name}`);
                } catch (e: any) {
                  notify(e?.message || '操作失败');
                } finally {
                  setBusy(false);
                }
              }}
            >
              <UserPlus size={14} />
              {followed ? '已关注' : '关注'}
            </button>
          </div>
        </div>
      </div>

      <div className="detail-body">
        {artist.briefDesc && <div className="desc">{artist.briefDesc.replace(/\s+/g, ' ').trim()}</div>}
        <div className="section">
          <div className="section-head">
            <h2 className="section-title">热门歌曲</h2>
          </div>
          {tracks.length ? (
            <TrackList tracks={tracks} onPlay={(i) => playQueue(tracks, i)} showAlbum />
          ) : (
            <Empty>暂无热门歌曲</Empty>
          )}
        </div>

        <div className="section">
          <div className="section-head">
            <h2 className="section-title">专辑</h2>
          </div>
          <div className="grid">
            {albums.loading && Array.from({ length: 8 }).map((_, i) => <CardSkeleton key={i} />)}
            {albumList.map((a: any) => (
              <Card
                key={a.id}
                art={pic(a.picUrl, 400)}
                title={a.name}
                sub={a.publishTime ? new Date(a.publishTime).getFullYear().toString() : `${a.size ?? 0} 首`}
                onClick={() => push({ name: 'album', id: a.id, title: a.name })}
              />
            ))}
          </div>
          {!albums.loading && albumList.length === 0 && <Empty>暂无专辑</Empty>}
        </div>
      </div>
    </div>
  );
}
