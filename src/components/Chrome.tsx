import React from 'react';
import { ChevronLeft, ChevronRight, Search, User, X } from 'lucide-react';
import { useLibrary, useNav } from '../lib/store';
import { pic } from '../lib/api';
import { onHeaderDoubleClick, startWindowDrag } from '../lib/drag';
import { handleClipKeys } from '../lib/clip';

const trafficIcon = {
  close: (
    <svg width="7" height="7" viewBox="0 0 8 8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round">
      <path d="M1.6 1.6 L6.4 6.4 M6.4 1.6 L1.6 6.4" fill="none" />
    </svg>
  ),
  min: (
    <svg width="7" height="7" viewBox="0 0 8 8" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round">
      <path d="M1.4 4 H6.6" />
    </svg>
  ),
  max: (
    <svg width="7" height="7" viewBox="0 0 8 8" stroke="currentColor" strokeWidth="1.2" fill="none">
      <path d="M1.5 1.5 H6.5 V6.5 H1.5 Z" />
    </svg>
  ),
};

export function Chrome() {
  const route = useNav((s) => s.route);
  const back = useNav((s) => s.back);
  const forward = useNav((s) => s.forward);
  const canBack = useNav((s) => s.canBack);
  const canForward = useNav((s) => s.canForward);
  const push = useNav((s) => s.push);
  const profile = useLibrary((s) => s.profile);
  const setLoginOpen = useLibrary((s) => s.setLoginOpen);
  const [kw, setKw] = React.useState('');
  const searchRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    const onFocusSearch = () => searchRef.current?.focus();
    window.addEventListener('kumone:focus-search', onFocusSearch);
    return () => window.removeEventListener('kumone:focus-search', onFocusSearch);
  }, []);

  const submit = () => {
    const q = kw.trim();
    if (!q) return;
    push({ name: 'search', query: q, title: q });
  };

  const title =
    route.name === 'playlist' || route.name === 'album' || route.name === 'artist'
      ? route.title || 'Kumone'
      : route.name === 'settings'
      ? '设置'
      : route.name === 'library'
      ? '我的音乐'
      : route.name === 'explore'
      ? '发现'
      : route.name === 'search'
      ? '搜索'
      : '首页';

  return (
    <header className="chrome" onPointerDown={startWindowDrag} onDoubleClick={onHeaderDoubleClick}>
      <div className="traffic">
        <button className="light close" onClick={() => window.kumone?.win.close()} title="关闭">
          {trafficIcon.close}
        </button>
        <button className="light min" onClick={() => window.kumone?.win.minimize()} title="最小化">
          {trafficIcon.min}
        </button>
        <button className="light max" onClick={() => window.kumone?.win.maximize()} title="缩放">
          {trafficIcon.max}
        </button>
      </div>

      <div className="nav-arrows">
        <button className="icon-btn" disabled={!canBack} onClick={back} title="后退">
          <ChevronLeft size={17} />
        </button>
        <button className="icon-btn" disabled={!canForward} onClick={forward} title="前进">
          <ChevronRight size={17} />
        </button>
      </div>

      <div className="chrome-title">{title}</div>
      <div className="chrome-spacer" />

      <div className="search-field">
        <Search size={13} />
        <input
          ref={searchRef}
          value={kw}
          onChange={(e) => setKw(e.target.value)}
          onKeyDown={(e) => {
            handleClipKeys(e);
            if (e.key === 'Enter') submit();
            if (e.key === 'Escape') (e.target as HTMLInputElement).blur();
          }}
          placeholder="搜索歌曲、歌手、专辑"
          spellCheck={false}
        />
        {kw ? (
          <button className="icon-btn" style={{ width: 18, height: 18 }} onClick={() => setKw('')}>
            <X size={11} />
          </button>
        ) : (
          <kbd>Ctrl K</kbd>
        )}
      </div>

      <button className="avatar-btn" onClick={() => (profile ? push({ name: 'library' }) : setLoginOpen(true))} title={profile ? profile.nickname : '登录'}>
        {profile ? <img src={pic(profile.avatarUrl, 96)} alt="" /> : <User size={14} />}
      </button>
    </header>
  );
}
