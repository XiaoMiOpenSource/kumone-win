import React from 'react';
import { Heart, Clock, ListMusic, LogIn, LogOut } from 'lucide-react';
import { api, pic } from '../lib/api';
import { useAsync } from '../lib/hooks';
import { useLibrary, useNav, usePlayer, useUi } from '../lib/store';
import { TrackList } from '../components/TrackList';
import { Card, CardSkeleton, Empty, LoadingBlock } from '../components/ui';
import { playCount } from '../lib/format';
import { playPlaylist } from '../lib/actions';

const SIZE = 120;

export function Library({ initialTab }: { initialTab?: string }) {
  const profile = useLibrary((s) => s.profile);
  const playlists = useLibrary((s) => s.playlists);
  const setLoginOpen = useLibrary((s) => s.setLoginOpen);
  const logout = useLibrary((s) => s.logout);
  const push = useNav((s) => s.push);
  const playQueue = usePlayer((s) => s.playQueue);
  const notify = useUi((s) => s.notify);

  const [tab, setTab] = React.useState<'liked' | 'recent' | 'playlists'>(
    initialTab === 'liked' ? 'liked' : initialTab === 'recent' ? 'recent' : 'playlists'
  );

  React.useEffect(() => {
    if (initialTab === 'liked') setTab('liked');
    else if (initialTab === 'recent') setTab('recent');
    else setTab('playlists');
  }, [initialTab]);

  const liked = useAsync(async () => {
    if (!profile) return [];
    const ids = await api.likedIds(profile.userId);
    if (!ids.length) return [];
    return api.songDetail(ids.slice(0, SIZE));
  }, [profile?.userId]);

  const recent = useAsync(async () => {
    if (!profile) return [];
    return api.recent(SIZE);
  }, [profile?.userId]);

  if (!profile) {
    return (
      <div className="page">
        <div className="page-head">
          <div>
            <div className="page-title">我的音乐</div>
            <div className="page-sub">登录后同步歌单与收藏</div>
          </div>
        </div>
        <div className="login-hint" style={{ marginTop: 20 }}>
          <div>
            <div style={{ fontWeight: 600, fontSize: 14 }}>还没有登录</div>
            <div style={{ color: 'var(--text-2)', fontSize: 12.5, marginTop: 3 }}>
              使用网易云音乐 App 扫码，即可查看我喜欢的音乐与最近播放。
            </div>
          </div>
          <button className="btn primary" onClick={() => setLoginOpen(true)}>
            <LogIn size={14} />
            扫码登录
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginBottom: 24 }}>
        <img src={pic(profile.avatarUrl, 200)} alt="" style={{ width: 76, height: 76, borderRadius: '50%', objectFit: 'cover' }} />
        <div style={{ minWidth: 0 }}>
          <div className="page-title" style={{ fontSize: 26 }}>
            {profile.nickname}
          </div>
          <div className="page-sub">
            {profile.vipType ? 'VIP 会员' : '普通会员'}
            {profile.signature ? ` · ${profile.signature}` : ''}
          </div>
        </div>
        <button
          className="btn ghost"
          style={{ marginLeft: 'auto' }}
          onClick={() => {
            void logout().catch(() => {});
            notify('已退出登录');
          }}
        >
          <LogOut size={14} />
          退出登录
        </button>
      </div>

      <div className="tabs">
        <button className={`tab${tab === 'playlists' ? ' active' : ''}`} onClick={() => setTab('playlists')}>
          歌单 ({playlists.length})
        </button>
        <button className={`tab${tab === 'liked' ? ' active' : ''}`} onClick={() => setTab('liked')}>
          我喜欢的音乐
        </button>
        <button className={`tab${tab === 'recent' ? ' active' : ''}`} onClick={() => setTab('recent')}>
          最近播放
        </button>
      </div>

      {tab === 'playlists' && (
        <div className="grid">
          {playlists.map((p) => (
            <Card
              key={p.id}
              art={pic(p.coverImgUrl, 400)}
              title={p.name}
              sub={`${p.trackCount ?? 0} 首${p.playCount ? ` · ${playCount(p.playCount)}` : ''}`}
              onClick={() => push({ name: 'playlist', id: p.id, title: p.name })}
              onPlay={() => playPlaylist(p.id)}
            />
          ))}
          {playlists.length === 0 && <Empty icon={<ListMusic size={24} />}>还没有歌单</Empty>}
        </div>
      )}

      {tab === 'liked' && (
        liked.loading && !liked.data ? (
          <LoadingBlock label="正在载入我喜欢的音乐" />
        ) : liked.data && liked.data.length ? (
          <TrackList tracks={liked.data} onPlay={(i) => playQueue(liked.data!, i)} />
        ) : (
          <Empty icon={<Heart size={24} />}>还没有喜欢的歌曲</Empty>
        )
      )}

      {tab === 'recent' && (
        recent.loading && !recent.data ? (
          <LoadingBlock label="正在载入最近播放" />
        ) : recent.data && recent.data.length ? (
          <TrackList tracks={recent.data} onPlay={(i) => playQueue(recent.data!, i)} />
        ) : (
          <Empty icon={<Clock size={24} />}>还没有播放记录</Empty>
        )
      )}
    </div>
  );
}
