import React from 'react';
import {
  SkipBack,
  SkipForward,
  Repeat,
  Repeat1,
  Shuffle,
  Heart,
  ListMusic,
  Mic2,
  Volume2,
  Volume1,
  VolumeX,
  ArrowRightLeft,
  Plus,
  Maximize2,
} from 'lucide-react';
import { usePlayer, useLibrary, useUi, useNav } from '../lib/store';
import { pic } from '../lib/api';
import { joinArtists, msToTime } from '../lib/format';
import { Slider, PlayButton } from './ui';

export function PlayerBar() {
  const track = usePlayer((s) => s.current);
  const playing = usePlayer((s) => s.playing);
  const progress = usePlayer((s) => s.progress);
  const duration = usePlayer((s) => s.duration);
  const volume = usePlayer((s) => s.volume);
  const muted = usePlayer((s) => s.muted);
  const mode = usePlayer((s) => s.mode);
  const source = usePlayer((s) => s.source);

  const likedIds = useLibrary((s) => s.likedIds);
  const toggleLike = useLibrary((s) => s.toggleLike);
  const toggleLogin = useLibrary((s) => s.setLoginOpen);
  const profile = useLibrary((s) => s.profile);

  const setImmersive = useUi((s) => s.setImmersive);
  const setQueueOpen = useUi((s) => s.setQueueOpen);
  const setDesktopLyrics = useUi((s) => s.setDesktopLyrics);
  const queueOpen = useUi((s) => s.queueOpen);
  const desktopLyrics = useUi((s) => s.desktopLyrics);
  const notify = useUi((s) => s.notify);
  const push = useNav((s) => s.push);

  const liked = track ? likedIds.includes(track.id) : false;
  const icon = (v: number) =>
    muted || v === 0 ? <VolumeX size={16} /> : v < 0.45 ? <Volume1 size={16} /> : <Volume2 size={16} />;

  const ModeIcon =
    mode === 'repeat-one' ? Repeat1 : mode === 'shuffle' ? Shuffle : mode === 'order' ? ArrowRightLeft : Repeat;
  const modeTitle = { 'repeat-all': '列表循环', 'repeat-one': '单曲循环', shuffle: '随机播放', order: '顺序播放' }[mode];

  return (
    <footer className="playerbar">
      <div className="pb-left">
        {track ? (
          <>
            <img
              className="pb-cover"
              src={pic(track.picUrl || track.album?.picUrl, 160)}
              alt=""
              onClick={() => setImmersive(true)}
              title="打开正在播放"
            />
            <div className="pb-info">
              <button
                className="pb-title linkish"
                onClick={() => setImmersive(true)}
                title={track.name}
                style={{ textAlign: 'left' }}
              >
                {track.name}
              </button>
              <button
                className="pb-artist linkish"
                onClick={() =>
                  track.artists[0]?.id && push({ name: 'artist', id: track.artists[0].id, title: track.artists[0].name })
                }
                style={{ textAlign: 'left' }}
              >
                {joinArtists(track.artists)}
              </button>
              {source ? (
                <span className="pb-source" title="灰色歌曲：由第三方音源提供">
                  解锁 · {source}
                </span>
              ) : null}
            </div>
            <button
              className={`icon-btn pb-like${liked ? ' liked' : ''}`}
              onClick={() => (profile ? void toggleLike(track.id) : toggleLogin(true))}
              title={liked ? '取消喜欢' : '喜欢'}
            >
              <Heart size={16} fill={liked ? 'currentColor' : 'none'} />
            </button>
          </>
        ) : (
          <div className="pb-info">
            <div className="pb-title" style={{ color: 'var(--text-3)' }}>
              未在播放
            </div>
            <div className="pb-artist">选一首歌开始</div>
          </div>
        )}
      </div>

      <div className="pb-center">
        <div className="pb-controls">
          <button className="icon-btn" onClick={() => usePlayer.getState().cycleMode()} title={modeTitle}>
            <ModeIcon size={16} />
          </button>
          <button className="icon-btn" onClick={() => usePlayer.getState().prev()} disabled={!track} title="上一首">
            <SkipBack size={17} fill="currentColor" strokeWidth={0} />
          </button>
          <PlayButton playing={playing} onClick={() => usePlayer.getState().toggle()} disabled={!track} size={34} />
          <button className="icon-btn" onClick={() => usePlayer.getState().next(false)} disabled={!track} title="下一首">
            <SkipForward size={17} fill="currentColor" strokeWidth={0} />
          </button>
          <button
            className="icon-btn"
            onClick={() => {
              if (!track) return;
              const added = usePlayer.getState().addToQueue([track]);
              notify(added ? '已加入播放队列' : '这首歌已经在队列里了');
            }}
            title="加入队列"
          >
            <Plus size={16} />
          </button>
          <button className="icon-btn" onClick={() => setImmersive(true)} title="正在播放">
            <Maximize2 size={15} />
          </button>
        </div>
        <div className="progress-row">
          <span className="time">{msToTime(progress * 1000)}</span>
          <Slider
            value={progress}
            max={duration || 1}
            onCommit={(v) => usePlayer.getState().seek(v)}
            disabled={!track}
          />
          <span className="time">{msToTime((duration || 0) * 1000)}</span>
        </div>
      </div>

      <div className="pb-right">
        <button
          className="icon-btn pb-lyrics"
          onClick={() => {
            if (desktopLyrics) {
              setDesktopLyrics(false);
              void window.kumone?.lyrics.close();
            } else {
              setDesktopLyrics(true);
              void window.kumone?.lyrics.open();
            }
          }}
          title="桌面歌词"
          style={desktopLyrics ? { color: 'var(--accent)' } : undefined}
        >
          <Mic2 size={16} />
        </button>
        <button
          className="icon-btn"
          onClick={() => setQueueOpen(!queueOpen)}
          title="播放队列"
          style={queueOpen ? { color: 'var(--accent)' } : undefined}
        >
          <ListMusic size={16} />
        </button>
        <div className="volume-wrap">
          <button
            className="icon-btn"
            style={{ width: 24, height: 24 }}
            onClick={() => usePlayer.getState().setMuted(!muted)}
            title="静音"
          >
            {icon(volume)}
          </button>
          <Slider value={muted ? 0 : volume} max={1} onChange={(v) => usePlayer.getState().setVolume(v)} />
        </div>
      </div>
    </footer>
  );
}
