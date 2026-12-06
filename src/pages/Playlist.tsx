import React from 'react';
import { createPortal } from 'react-dom';
import { Play, Shuffle, Heart, MoreHorizontal, Check, Copy, Trash2, Download } from 'lucide-react';
import { api, pic, normalizeTrack } from '../lib/api';
import { useAsync } from '../lib/hooks';
import { useLibrary, usePlayer, useUi, useNav } from '../lib/store';
import { TrackList } from '../components/TrackList';
import { LoadingBlock, Empty, PopMenu } from '../components/ui';
import { playCount } from '../lib/format';
import { shufflePlay } from '../lib/actions';

export function PlaylistPage({ id }: { id: number }) {
  const { data, loading, error, reload } = useAsync(() => api.playlist(id), [id]);
  const playQueue = usePlayer((s) => s.playQueue);
  const profile = useLibrary((s) => s.profile);
  const setLoginOpen = useLibrary((s) => s.setLoginOpen);
  const refreshLibrary = useLibrary((s) => s.refreshLibrary);
  const notify = useUi((s) => s.notify);
  const reset = useNav((s) => s.reset);
  const [menu, setMenu] = React.useState<{ x: number; y: number } | null>(null);
  const [subBusy, setSubBusy] = React.useState(false);
  const [askDelete, setAskDelete] = React.useState(false);

  const playlist = data?.playlist;
  const tracks = React.useMemo(
    () => (playlist?.tracks || []).map(normalizeTrack).filter((t: any) => t.id),
    [playlist]
  );
  const isMine = Boolean(profile && playlist && playlist.creator?.userId === profile.userId);

  const playAll = (shuffle = false) => {
    if (!tracks.length) return;
    if (shuffle) shufflePlay(tracks);
    else playQueue(tracks, 0);
  };

  const toggleSub = async () => {
    if (!profile) {
      setLoginOpen(true);
      return;
    }
    if (!playlist) return;
    setSubBusy(true);
    try {
      await api.playlistSubscribe(playlist.id, !playlist.subscribed);
      notify(playlist.subscribed ? '已取消收藏' : '已收藏歌单');
      reload();
      void refreshLibrary();
    } catch (e: any) {
      notify(e?.message || '操作失败');
    } finally {
      setSubBusy(false);
    }
  };

  if (loading && !playlist) return <LoadingBlock label="正在载入歌单" />;
  if (error) return <Empty>{error}</Empty>;
  if (!playlist) return <Empty>歌单不存在</Empty>;

  return (
    <div className="page wide">
      <div className="detail-hero">
        <div className="hero-bg" style={{ backgroundImage: `url(${pic(playlist.coverImgUrl, 800)})` }} />
        <div className="hero-fade" />
        <img className="detail-cover" src={pic(playlist.coverImgUrl, 600)} alt="" decoding="async" />
        <div className="detail-meta">
          <div className="detail-kind">歌单</div>
          <div className="detail-title">{playlist.name}</div>
          <div className="detail-by">
            {playlist.creator?.avatarUrl && <img src={pic(playlist.creator.avatarUrl, 64)} alt="" />}
            <span style={{ fontWeight: 600 }}>{playlist.creator?.nickname || '网易云音乐'}</span>
            <span>·</span>
            <span>{tracks.length} 首</span>
            {playlist.playCount != null && (
              <>
                <span>·</span>
                <span>{playCount(playlist.playCount)} 次播放</span>
              </>
            )}
          </div>
          <div className="detail-actions">
            <button className="btn primary" onClick={() => playAll()} disabled={!tracks.length}>
              <Play size={13} fill="currentColor" strokeWidth={0} />
              播放
            </button>
            <button className="btn" onClick={() => playAll(true)} disabled={!tracks.length}>
              <Shuffle size={13} />
              随机
            </button>
            <button className="btn ghost" onClick={toggleSub} disabled={subBusy || isMine}>
              {playlist.subscribed ? <Check size={14} /> : <Heart size={14} />}
              {isMine ? '我的歌单' : playlist.subscribed ? '已收藏' : '收藏'}
            </button>
            <button className="icon-btn" onClick={(e) => setMenu({ x: e.clientX, y: e.clientY })} title="更多">
              <MoreHorizontal size={17} />
            </button>
          </div>
        </div>
      </div>

      <div className="detail-body">
        {playlist.description && <div className="desc">{playlist.description.replace(/\s+/g, ' ').trim()}</div>}
        <TrackList tracks={tracks} onPlay={(i) => playQueue(tracks, i)} />
      </div>

      {menu && (
        <PopMenu
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
          items={[
            {
              label: '复制歌单链接',
              icon: <Copy size={14} />,
              onClick: () => {
                void navigator.clipboard?.writeText(`https://music.163.com/playlist?id=${playlist.id}`);
                notify('链接已复制');
              },
            },
            {
              label: '将全部歌曲加入队列',
              icon: <Download size={14} />,
              onClick: () => {
                const added = usePlayer.getState().addToQueue(tracks);
                notify(added ? `已加入 ${added} 首` : '这些歌已经在队列里了');
              },
            },
            isMine
              ? {
                  label: '删除这个歌单',
                  icon: <Trash2 size={14} />,
                  danger: true,
                  onClick: () => setAskDelete(true),
                }
              : null,
          ]}
        />
      )}

      {askDelete &&
        createPortal(
          <div className="overlay prompt-overlay" onClick={() => setAskDelete(false)}>
            <div className="sheet prompt-sheet" onClick={(e) => e.stopPropagation()}>
              <h3>删除歌单</h3>
              <p className="prompt-text">「{playlist?.name}」将被删除，其中的歌曲不会从我的音乐里消失。</p>
              <div className="prompt-actions">
                <button className="btn ghost" onClick={() => setAskDelete(false)}>
                  取消
                </button>
                <button
                  className="btn primary"
                  onClick={async () => {
                    setAskDelete(false);
                    try {
                      await api.playlistRemove(id);
                      notify('歌单已删除');
                      await refreshLibrary();
                      reset({ name: 'library' });
                    } catch (e: any) {
                      notify(e?.message || '删除失败');
                    }
                  }}
                >
                  删除
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
