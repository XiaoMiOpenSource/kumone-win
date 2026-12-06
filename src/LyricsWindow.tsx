import React from 'react';
import { X } from 'lucide-react';
import { parseLyrics, pic } from './lib/api';
import type { LyricLine } from './lib/types';

interface State {
  id?: number;
  title?: string;
  artist?: string;
  progress?: number;
  duration?: number;
  playing?: boolean;
  cover?: string;
}

export function LyricsWindow() {
  const [state, setState] = React.useState<State>({});
  const [lines, setLines] = React.useState<LyricLine[]>([]);

  React.useEffect(() => {
    const off = window.kumone?.player.onState((payload: State) => setState(payload || {}));
    return () => off?.();
  }, []);

  React.useEffect(() => {
    const id = state.id;
    if (!id) {
      setLines([]);
      return;
    }
    let alive = true;
    window.kumone
      ?.call('song.lyric', id)
      .then((res: any) => {
        if (!alive) return;
        if (res?.ok) setLines(parseLyrics(res.data).lines);
        else setLines([]);
      })
      .catch(() => alive && setLines([]));
    return () => {
      alive = false;
    };
  }, [state.id]);

  const idx = React.useMemo(() => {
    const t = (state.progress || 0) + 0.2;
    let i = -1;
    for (let k = 0; k < lines.length; k++) {
      if (lines[k].time <= t) i = k;
      else break;
    }
    return i;
  }, [lines, state.progress]);

  const current = idx >= 0 ? lines[idx] : null;
  const next = idx + 1 < lines.length ? lines[idx + 1] : null;

  return (
    <div className="lyrics-window">
      <div className="lw-bar">
        <button className="icon-btn" style={{ width: 22, height: 22, color: 'rgba(255,255,255,.75)' }} onClick={() => window.kumone?.lyrics.close()}>
          <X size={12} />
        </button>
      </div>
      {state.cover && (
        <img
          src={pic(state.cover, 96)}
          alt=""
          style={{ position: 'absolute', left: 12, top: 12, width: 44, height: 44, borderRadius: 9, opacity: 0.85 }}
        />
      )}
      <div className="lw-main">{current ? current.text : state.title || 'Kumone'}</div>
      <div className="lw-sub">{current ? next?.text || '' : state.artist || '桌面歌词'}</div>
      <div className="lw-meta">
        {state.title ? `${state.title} · ${state.artist || ''}` : ''}
      </div>
    </div>
  );
}
