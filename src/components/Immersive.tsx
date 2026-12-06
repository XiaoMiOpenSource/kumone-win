import React from 'react';
import {
  ChevronDown,
  SkipBack,
  SkipForward,
  Play,
  Pause,
  Repeat,
  Repeat1,
  Shuffle,
  Heart,
  ArrowRightLeft,
  ListMusic,
  Mic2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { usePlayer, useLibrary, useUi, useNav } from '../lib/store';
import { api, pic, parseLyrics } from '../lib/api';
import type { LyricLine } from '../lib/types';
import { joinArtists, msToTime } from '../lib/format';
import { Slider } from './ui';
import { onHeaderDoubleClick, startWindowDrag } from '../lib/drag';

export function Immersive() {
  const track = usePlayer((s) => s.current);
  const playing = usePlayer((s) => s.playing);
  const progress = usePlayer((s) => s.progress);
  const duration = usePlayer((s) => s.duration);
  const mode = usePlayer((s) => s.mode);
  const unlockedLyric = usePlayer((s) => s.unlockedLyric);
  const immersive = useUi((s) => s.immersive);
  const setImmersive = useUi((s) => s.setImmersive);
  const setQueueOpen = useUi((s) => s.setQueueOpen);
  const setDesktopLyrics = useUi((s) => s.setDesktopLyrics);
  const likedIds = useLibrary((s) => s.likedIds);
  const toggleLike = useLibrary((s) => s.toggleLike);
  const profile = useLibrary((s) => s.profile);
  const setLoginOpen = useLibrary((s) => s.setLoginOpen);
  const push = useNav((s) => s.push);
  const [lines, setLines] = React.useState<LyricLine[]>([]);
  const [rawText, setRawText] = React.useState('');
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const lineRefs = React.useRef<(HTMLDivElement | null)[]>([]);

  React.useEffect(() => {
    if (!track) {
      setLines([]);
      setRawText('');
      return;
    }
    let alive = true;
    setLines([]);
    if (unlockedLyric) {
      const borrowed = parseLyrics({ lrc: { lyric: unlockedLyric } });
      setLines(borrowed.lines);
      setRawText('');
      return;
    }
    api
      .lyric(track)
      .then((raw) => {
        if (!alive) return;
        const data = parseLyrics(raw);
        setLines(data.lines);
        setRawText(data.lines.length ? '' : raw?.lrc?.lyric || '');
      })
      .catch(() => {
        if (alive) setLines([]);
      });
    return () => {
      alive = false;
    };
  }, [track?.id, unlockedLyric]);

  const activeIdx = React.useMemo(() => {
    if (!lines.length) return -1;
    const t = progress + 0.15;
    let idx = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].time <= t) idx = i;
      else break;
    }
    return idx;
  }, [lines, progress]);

  React.useEffect(() => {
    const box = scrollRef.current;
    if (!box || activeIdx < 0) return;
    const el = lineRefs.current[activeIdx];
    if (!el) return;
    const boxParent = box.parentElement;
    const height = boxParent ? boxParent.clientHeight : window.innerHeight;
    const top = el.offsetTop - box.offsetTop;
    box.style.transform = `translateY(${height * 0.42 - top - el.offsetHeight / 2}px)`;
  }, [activeIdx]);

  const ModeIcon = mode === 'repeat-one' ? Repeat1 : mode === 'shuffle' ? Shuffle : mode === 'order' ? ArrowRightLeft : Repeat;
  const cover = pic(track?.picUrl || track?.album?.picUrl, 640);
  const liked = track ? likedIds.includes(track.id) : false;

  return (
    <AnimatePresence>
      {immersive && track && (
        <motion.div
          className="immersive"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          transition={{ duration: 0.34, ease: [0.22, 0.82, 0.24, 1] }}
        >
          <div className="immersive-bg" style={{ backgroundImage: `url(${cover})` }} />
          <div className="immersive-scrim" />

          <div className="immersive-top" onPointerDown={startWindowDrag} onDoubleClick={onHeaderDoubleClick}>
            <button className="icon-btn" style={{ color: 'rgba(255,255,255,.8)' }} onClick={() => setImmersive(false)} title="收起">
              <ChevronDown size={20} />
            </button>
            <div className="drag-space" style={{ textAlign: 'center', fontSize: 11, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,.45)', fontWeight: 600 }}>
              正在播放
            </div>
            <button className="icon-btn" style={{ color: 'rgba(255,255,255,.8)' }} onClick={() => setQueueOpen(true)} title="播放队列">
              <ListMusic size={18} />
            </button>
          </div>

          <div className="immersive-body">
            <div className="immersive-cover-wrap">
              <motion.img
                key={track.id}
                className="immersive-cover"
                src={cover}
                alt=""
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.5, ease: [0.22, 0.82, 0.24, 1] }}
              />
              <div className="immersive-meta" style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="t" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {track.name}
                  </div>
                  <button
                    className="a linkish"
                    style={{ textAlign: 'left' }}
                    onClick={() => track.artists[0]?.id && push({ name: 'artist', id: track.artists[0].id, title: track.artists[0].name })}
                  >
                    {joinArtists(track.artists)}
                    {track.album?.name ? ` — ${track.album.name}` : ''}
                  </button>
                </div>
                <button
                  className="icon-btn"
                  style={{ color: liked ? '#fa2d48' : 'rgba(255,255,255,.65)' }}
                  onClick={() => (profile ? void toggleLike(track.id) : setLoginOpen(true))}
                >
                  <Heart size={20} fill={liked ? 'currentColor' : 'none'} />
                </button>
              </div>
            </div>

            <div className="immersive-lyrics">
              <div className="lyrics-scroll" ref={scrollRef}>
                {lines.length === 0 && (
                  <div className="lyric-line" style={{ opacity: 0.5 }}>
                    {rawText ? '纯音乐，请欣赏' : '暂无歌词'}
                  </div>
                )}
                {lines.map((line, i) => (
                  <div
                    key={i}
                    ref={(el) => {
                      lineRefs.current[i] = el;
                    }}
                    className={`lyric-line${i === activeIdx ? ' active' : ''}`}
                    onClick={() => usePlayer.getState().seek(line.time)}
                  >
                    {line.text}
                    {line.translation && <span className="trans">{line.translation}</span>}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="immersive-bottom">
            <div className="progress-row">
              <span className="time">{msToTime(progress * 1000)}</span>
              <Slider value={progress} max={duration || 1} onCommit={(v) => usePlayer.getState().seek(v)} />
              <span className="time">{msToTime((duration || 0) * 1000)}</span>
            </div>
            <div className="immersive-controls">
              <button className="icon-btn" onClick={() => usePlayer.getState().cycleMode()} title="播放模式">
                <ModeIcon size={19} />
              </button>
              <button className="icon-btn" onClick={() => usePlayer.getState().prev()} title="上一首">
                <SkipBack size={22} fill="currentColor" strokeWidth={0} />
              </button>
              <button
                className="immersive-play"
                onClick={() => usePlayer.getState().toggle()}
                title={playing ? '暂停' : '播放'}
              >
                {playing ? (
                  <Pause size={20} fill="currentColor" strokeWidth={0} />
                ) : (
                  <Play size={20} fill="currentColor" strokeWidth={0} style={{ marginLeft: 2 }} />
                )}
              </button>
              <button className="icon-btn" onClick={() => usePlayer.getState().next(false)} title="下一首">
                <SkipForward size={22} fill="currentColor" strokeWidth={0} />
              </button>
              <button
                className="icon-btn"
                onClick={() => {
                  void (async () => {
                    const open = await window.kumone?.lyrics.isOpen();
                    if (open) {
                      window.kumone?.lyrics.close();
                      setDesktopLyrics(false);
                    } else {
                      window.kumone?.lyrics.open();
                      setDesktopLyrics(true);
                    }
                  })();
                }}
                title="桌面歌词"
              >
                <Mic2 size={19} />
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

