import React from 'react';
import { Play, Heart, MoreHorizontal, Plus, ListPlus, Copy, Disc3 } from 'lucide-react';
import type { Track } from '../lib/types';
import { msToTime, joinArtists } from '../lib/format';
import { api, pic } from '../lib/api';
import { usePlayer, useLibrary, useNav, useUi } from '../lib/store';
import { PopMenu } from './ui';

/* ── playlist picker ─────────────────────────────────────────── */
function PlaylistPicker({ track, onClose }: { track: Track; onClose: () => void }) {
  const playlists = useLibrary((s) => s.playlists);
  const profile = useLibrary((s) => s.profile);
  const notify = useUi((s) => s.notify);
  const [busy, setBusy] = React.useState<number | null>(null);

  const handle = async (pid: number, name: string) => {
    setBusy(pid);
    try {
      await api.playlistAdd(pid, [track.id]);
      notify(`已添加到「${name}」`);
      onClose();
    } catch (e: any) {
      notify(e?.message || '添加失败');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="overlay" onMouseDown={onClose} style={{ zIndex: 210, backdropFilter: 'blur(6px)' }}>
      <div className="picker" onMouseDown={(e) => e.stopPropagation()}>
        <div className="picker-head">添加到歌单</div>
        <div className="picker-track">
          {track.picUrl && <img src={pic(track.picUrl, 80)} alt="" loading="lazy" decoding="async" />}
          <div>
            <div className="pt">{track.name}</div>
            <div className="pa">{joinArtists(track.artists)}</div>
          </div>
        </div>
        <div className="picker-list">
          {!profile && <div className="picker-empty">登录后可添加到你的歌单</div>}
          {profile && playlists.length === 0 && <div className="picker-empty">还没有创建歌单</div>}
          {playlists.map((p) => (
            <button key={p.id} className="picker-item" onClick={() => handle(p.id, p.name)} disabled={busy === p.id}>
              {p.coverImgUrl ? (
                <img src={pic(p.coverImgUrl, 72)} alt="" loading="lazy" decoding="async" />
              ) : (
                <span className="picker-ph">
                  <Disc3 size={16} />
                </span>
              )}
              <span className="name">{p.name}</span>
              <span className="count">{p.trackCount ?? 0} 首</span>
              {busy === p.id && <span className="spinner" style={{ width: 13, height: 13 }} />}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ── track list ─────────────────────────────────────────────── */
interface TrackListProps {
  tracks: Track[];
  onPlay: (index: number) => void;
  showAlbum?: boolean;
  showIndex?: boolean;
  onRemove?: (index: number) => void;
  className?: string;
}

export function TrackList({ tracks, onPlay, showAlbum = true, showIndex = true, onRemove, className }: TrackListProps) {
  const current = usePlayer((s) => s.current);
  const playing = usePlayer((s) => s.playing);
  const playNext = usePlayer((s) => s.playNext);
  const likedIds = useLibrary((s) => s.likedIds);
  const toggleLike = useLibrary((s) => s.toggleLike);
  const profile = useLibrary((s) => s.profile);
  const push = useNav((s) => s.push);
  const notify = useUi((s) => s.notify);
  const [menu, setMenu] = React.useState<{ x: number; y: number; track: Track; index: number } | null>(null);
  const [picker, setPicker] = React.useState<Track | null>(null);

  const openMenu = (e: React.MouseEvent, track: Track, index: number) => {
    e.stopPropagation();
    setMenu({ x: e.clientX, y: e.clientY, track, index });
  };

  const like = async (e: React.MouseEvent, track: Track) => {
    e.stopPropagation();
    if (!profile) {
      notify('请先登录');
      return;
    }
    const on = !likedIds.includes(track.id);
    const ok = await toggleLike(track.id);
    if (ok) notify(on ? '已添加到我喜欢' : '已取消喜欢');
  };

  return (
    <>
      <table className={`track-table${className ? ' ' + className : ''}`}>
        <thead>
          <tr>
            <th className="track-index">#</th>
            <th>标题</th>
            {showAlbum && <th style={{ width: '26%' }}>专辑</th>}
            <th style={{ width: 56 }} />
            <th style={{ width: 92 }} />
          </tr>
        </thead>
        <tbody>
          {tracks.map((t, i) => {
            const isNow = current?.id === t.id;
            const liked = likedIds.includes(t.id);
            return (
              <tr
                key={`${t.id}-${i}`}
                className={`track-row${isNow ? ' now' : ''}`}
                tabIndex={0}
                onDoubleClick={() => onPlay(i)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onPlay(i);
                  }
                }}
              >
                <td className="track-index">
                  {isNow && playing ? (
                    <span className="eq">
                      <i />
                      <i />
                      <i />
                    </span>
                  ) : (
                    <span className="num">{i + 1}</span>
                  )}
                  <button className="play" onClick={() => onPlay(i)} title="播放">
                    <Play size={12} fill="currentColor" strokeWidth={0} />
                  </button>
                </td>
                <td>
                  <div className="track-name">
                    <div className="track-title">
                      <span>{t.name}</span>
                      {t.fee === 1 && <span className="badge">VIP</span>}
                      {t.noCopyright && <span className="badge">无版权</span>}
                    </div>
                    <button
                      className="track-sub linkish"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (t.artists[0]?.id) push({ name: 'artist', id: t.artists[0].id, title: t.artists[0].name });
                      }}
                    >
                      {joinArtists(t.artists)}
                    </button>
                  </div>
                </td>
                {showAlbum && (
                  <td>
                    <button
                      className="track-album linkish"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (t.album?.id) push({ name: 'album', id: t.album.id, title: t.album.name });
                      }}
                    >
                      {t.album?.name}
                    </button>
                  </td>
                )}
                <td className="track-dur">{msToTime(t.duration)}</td>
                <td className="track-actions">
                  <button className={`icon-btn${liked ? ' liked' : ''}`} onClick={(e) => like(e, t)} title={liked ? '取消喜欢' : '喜欢'}>
                    <Heart size={14} fill={liked ? 'currentColor' : 'none'} />
                  </button>
                  <button className="icon-btn" onClick={(e) => openMenu(e, t, i)} title="更多">
                    <MoreHorizontal size={15} />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {menu && (
        <PopMenu
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
          items={[
            {
              label: '下一首播放',
              icon: <ListPlus size={14} />,
              onClick: () => {
                playNext(menu.track);
                notify('已设为下一首播放');
              },
            },
            { label: '添加到歌单…', icon: <Plus size={14} />, onClick: () => setPicker(menu.track), disabled: !profile },
            {
              label: likedIds.includes(menu.track.id) ? '取消喜欢' : '喜欢',
              icon: <Heart size={14} />,
              onClick: () => {
                const on = !likedIds.includes(menu.track.id);
                void toggleLike(menu.track.id).then((ok) => ok && notify(on ? '已添加到我喜欢' : '已取消喜欢'));
              },
              disabled: !profile,
            },
            null,
            {
              label: '复制歌曲链接',
              icon: <Copy size={14} />,
              onClick: () => {
                const link = `https://music.163.com/song?id=${menu.track.id}`;
                navigator.clipboard?.writeText(link).then(
                  () => notify('链接已复制'),
                  () => notify('复制失败，请手动复制'),
                );
              },
            },
            onRemove
              ? {
                  label: '从列表移除',
                  icon: <Disc3 size={14} />,
                  danger: true,
                  onClick: () => onRemove(menu.index),
                }
              : null,
          ]}
        />
      )}

      {picker && <PlaylistPicker track={picker} onClose={() => setPicker(null)} />}
    </>
  );
}
