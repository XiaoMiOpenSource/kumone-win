import React from 'react';
import { createPortal } from 'react-dom';
import { Home, Compass, Search, Heart, ListMusic, Radio, Clock, Plus, Settings, LogIn } from 'lucide-react';
import { useLibrary, useNav, useUi } from '../lib/store';
import { api, pic } from '../lib/api';
import { onHeaderDoubleClick, startWindowDrag } from '../lib/drag';

export function Sidebar() {
  const route = useNav((s) => s.route);
  const push = useNav((s) => s.push);
  const profile = useLibrary((s) => s.profile);
  const playlists = useLibrary((s) => s.playlists);
  const setLoginOpen = useLibrary((s) => s.setLoginOpen);
  const setQueueOpen = useUi((s) => s.setQueueOpen);

  const active = (name: string, id?: number) => route.name === name && (id == null || route.id === id);

  // 车机 WebView 上 prompt/confirm 可能不弹或卡住线程，改成自绘对话框
  const [creating, setCreating] = React.useState<string | null>(null);

  const submitCreate = async () => {
    const name = (creating || '').trim();
    if (!name) return;
    setCreating(null);
    try {
      await api.playlistCreate(name);
      await useLibrary.getState().refreshLibrary();
      useUi.getState().notify('歌单已创建');
    } catch (e: any) {
      useUi.getState().notify(e?.message || '创建失败');
    }
  };

  return (
    <aside className="sidebar" onPointerDown={startWindowDrag} onDoubleClick={onHeaderDoubleClick}>
      <div className="side-group">
        <button className={`side-item${active('home') ? ' active' : ''}`} onClick={() => push({ name: 'home' })}>
          <Home size={16} />
          首页
        </button>
        <button className={`side-item${active('explore') ? ' active' : ''}`} onClick={() => push({ name: 'explore' })}>
          <Compass size={16} />
          发现
        </button>
        <button className={`side-item${active('search') ? ' active' : ''}`} onClick={() => push({ name: 'search' })}>
          <Search size={16} />
          搜索
        </button>
        <button className={`side-item${active('library') ? ' active' : ''}`} onClick={() => push({ name: 'library' })}>
          <ListMusic size={16} />
          我的音乐
        </button>
      </div>

      <div className="side-group">
        <div className="side-label">我的歌单</div>
        <button className="side-item" onClick={() => push({ name: 'library', title: 'liked' })}>
          <Heart size={16} style={{ color: 'var(--accent)' }} />
          我喜欢的音乐
        </button>
        <button className="side-item" onClick={() => setQueueOpen(true)}>
          <Radio size={16} />
          播放队列
        </button>
      </div>

      <div className="side-group" style={{ minHeight: 0 }}>
        <div className="side-label" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span>歌单 ({playlists.length})</span>
          <button
            className="icon-btn"
            style={{ width: 20, height: 20 }}
            title="创建歌单"
            onClick={() => {
              if (!profile) {
                setLoginOpen(true);
                return;
              }
              setCreating('新建歌单');
            }}
          >
            <Plus size={13} />
          </button>
        </div>
        <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 1 }}>
          {playlists.map((p) => (
            <button
              key={p.id}
              className={`side-playlist${active('playlist', p.id) ? ' active' : ''}`}
              onClick={() => push({ name: 'playlist', id: p.id, title: p.name })}
              title={p.name}
            >
              {p.coverImgUrl ? <img src={pic(p.coverImgUrl, 96)} alt="" loading="lazy" decoding="async" /> : <Clock size={16} />}
              <span>{p.name}</span>
            </button>
          ))}
          {!profile && (
            <button className="side-playlist" onClick={() => setLoginOpen(true)}>
              <LogIn size={15} />
              <span>登录以同步歌单</span>
            </button>
          )}
        </div>
      </div>

      <div style={{ marginTop: 'auto' }}>
        <button className={`side-item${active('settings') ? ' active' : ''}`} onClick={() => push({ name: 'settings' })}>
          <Settings size={16} />
          设置
        </button>
      </div>

      {creating !== null &&
        createPortal(
          <div className="overlay prompt-overlay" onClick={() => setCreating(null)}>
            <div className="sheet prompt-sheet" onClick={(e) => e.stopPropagation()}>
              <h3>新建歌单</h3>
              <input
                className="prompt-input"
                autoFocus
                value={creating}
                placeholder="歌单名称"
                maxLength={40}
                onChange={(e) => setCreating(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void submitCreate();
                  if (e.key === 'Escape') setCreating(null);
                }}
              />
              <div className="prompt-actions">
                <button className="btn ghost" onClick={() => setCreating(null)}>
                  取消
                </button>
                <button className="btn primary" disabled={!creating.trim()} onClick={() => void submitCreate()}>
                  创建
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </aside>
  );
}
