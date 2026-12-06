import React from 'react';
import { Play, Sparkles, Radio, CalendarDays } from 'lucide-react';
import { api, pic } from '../lib/api';
import { useAsync } from '../lib/hooks';
import { Card, CardSkeleton, Empty } from '../components/ui';
import { useLibrary, useNav, usePlayer, useUi } from '../lib/store';
import { greeting, dateLabel, playCount, secondsToTime, joinArtists } from '../lib/format';
import { playPlaylist } from '../lib/actions';

function Section({ title, more, children }: { title: string; more?: () => void; children: React.ReactNode }) {
  return (
    <section className="section">
      <div className="section-head">
        <h2 className="section-title">{title}</h2>
        {more && (
          <button className="section-more" onClick={more}>
            查看全部
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

export function Home() {
  const profile = useLibrary((s) => s.profile);
  const push = useNav((s) => s.push);
  const notify = useUi((s) => s.notify);
  const playQueue = usePlayer((s) => s.playQueue);
  const playFm = usePlayer((s) => s.playFm);
  const resume = usePlayer((s) => s.current);
  const resumePlaying = usePlayer((s) => s.playing);
  const resumeAt = usePlayer((s) => s.progress);
  const resumeDur = usePlayer((s) => s.duration);

  const daily = useAsync(() => api.daily(), [profile?.userId]);
  const radar = useAsync(() => (profile ? api.radar() : Promise.resolve([] as any[])), [profile?.userId]);
  const hot = useAsync(() => api.explore('全部', 16), []);
  const toplists = useAsync(() => api.toplists(), []);
  const albums = useAsync(() => api.newAlbums(16), []);
  const artists = useAsync(() => api.topArtists(14), []);

  const playDaily = () => {
    if (!daily.data?.length) {
      notify(profile ? '每日推荐还在生成' : '登录后查看每日推荐');
      return;
    }
    playQueue(daily.data, 0);
  };

  const today = new Date();

  return (
    <div className="page">
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 18, marginBottom: 26 }}>
        <div>
          <div className="page-title">{greeting()}{profile ? `，${profile.nickname}` : ''}</div>
          <div className="page-sub">{dateLabel()}</div>
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 10 }}>
          <button className="btn" onClick={() => push({ name: 'explore' })}>
            <Sparkles size={14} />
            发现音乐
          </button>
          <button className="btn primary" onClick={playDaily}>
            <Play size={13} fill="currentColor" strokeWidth={0} />
            播放每日推荐
          </button>
        </div>
      </div>

      {resume && !resumePlaying ? (
        <button className="resume-bar" onClick={() => usePlayer.getState().toggle()} title="继续上次播放">
          <img className="resume-art" src={pic(resume.picUrl || resume.album?.picUrl, 96)} alt="" />
          <span className="resume-text">
            <span className="resume-eyebrow">继续播放</span>
            <span className="resume-title">{resume.name}</span>
            <span className="resume-sub">
              {joinArtists(resume.artists) || '未知歌手'}
              {resumeAt > 1 && resumeDur > 0 ? ` · ${secondsToTime(resumeAt)} / ${secondsToTime(resumeDur)}` : ''}
            </span>
          </span>
          <span className="resume-play">
            <Play size={18} fill="currentColor" strokeWidth={0} />
          </span>
        </button>
      ) : null}

      <div className="row" style={{ marginBottom: 34 }}>
        <button className="daily-card" onClick={playDaily} style={{ textAlign: 'left' }}>
          <div className="daily-art">
            <div>
              <div className="daily-month">{today.toLocaleString('en-US', { month: 'short' }).toUpperCase()}</div>
              <div className="daily-day">{today.getDate()}</div>
            </div>
            <div className="daily-foot">每日推荐 · {daily.data?.length || 0} 首</div>
          </div>
          <div className="card-title">每日歌曲推荐</div>
          <div className="card-sub">根据你的口味生成</div>
        </button>

        <button
          className="daily-card"
          onClick={async () => {
            try {
              const tracks = await api.fm();
              if (tracks.length) playFm(tracks);
              else notify('私人 FM 需要先登录');
            } catch (e: any) {
              notify(e?.message || '私人 FM 加载失败');
            }
          }}
          style={{ textAlign: 'left' }}
        >
          <div
            className="daily-art"
            style={{ background: 'linear-gradient(150deg,#6a5cff,#3c2ed6 55%,#241a99)' }}
          >
            <Radio size={30} style={{ opacity: 0.92 }} />
            <div className="daily-foot">私人 FM · 无限流</div>
          </div>
          <div className="card-title">私人 FM</div>
          <div className="card-sub">越听越懂你</div>
        </button>

        <button
          className="daily-card"
          onClick={async () => {
            try {
              const recent = await api.recent(80);
              if (recent.length) playQueue(recent, 0);
              else notify('还没有听歌记录');
            } catch (e: any) {
              notify(e?.message || '加载失败');
            }
          }}
          style={{ textAlign: 'left' }}
        >
          <div
            className="daily-art"
            style={{ background: 'linear-gradient(150deg,#0fb6a7,#0a8b84 55%,#076b66)' }}
          >
            <CalendarDays size={30} style={{ opacity: 0.92 }} />
            <div className="daily-foot">最近播放</div>
          </div>
          <div className="card-title">继续聆听</div>
          <div className="card-sub">从上次接着播放</div>
        </button>
      </div>

      <Section title="为你推荐" more={() => push({ name: 'explore' })}>
        <div className="row">
          {radar.loading
            ? Array.from({ length: 6 }).map((_, i) => <CardSkeleton key={i} />)
            : (radar.data?.length ? radar.data : hot.data || []).slice(0, 16).map((p) => (
                <Card
                  key={p.id}
                  art={pic(p.coverImgUrl, 400)}
                  title={p.name}
                  sub={p.playCount ? playCount(p.playCount) : `${p.trackCount ?? 0} 首`}
                  onClick={() => push({ name: 'playlist', id: p.id, title: p.name })}
                  onPlay={() => playPlaylist(p.id)}
                />
              ))}
          {!radar.loading && !radar.data?.length && !hot.data?.length && <Empty>暂无推荐</Empty>}
        </div>
      </Section>

      <Section title="排行榜" more={() => push({ name: 'explore' })}>
        <div className="row">
          {toplists.loading
            ? Array.from({ length: 5 }).map((_, i) => <CardSkeleton key={i} />)
            : (toplists.data || []).slice(0, 10).map((p) => (
                <Card
                  key={p.id}
                  art={pic(p.coverImgUrl, 400)}
                  title={p.name}
                  sub="榜单"
                  onClick={() => push({ name: 'playlist', id: p.id, title: p.name })}
                  onPlay={() => playPlaylist(p.id)}
                />
              ))}
        </div>
      </Section>

      <Section title="新碟上架">
        <div className="row">
          {albums.loading
            ? Array.from({ length: 7 }).map((_, i) => <CardSkeleton key={i} />)
            : (albums.data || []).map((a) => (
                <Card
                  key={a.id}
                  art={pic(a.picUrl, 400)}
                  title={a.name}
                  sub={a.artists.map((x) => x.name).join(' / ')}
                  onClick={() => push({ name: 'album', id: a.id, title: a.name })}
                />
              ))}
        </div>
      </Section>

      <Section title="热门歌手">
        <div className="row">
          {artists.loading
            ? Array.from({ length: 6 }).map((_, i) => <CardSkeleton key={i} />)
            : (artists.data || []).slice(0, 12).map((a) => (
                <Card
                  key={a.id}
                  art={pic(a.picUrl, 400)}
                  title={a.name}
                  sub={a.albumSize ? `${a.albumSize} 张专辑` : '歌手'}
                  round
                  onClick={() => push({ name: 'artist', id: a.id, title: a.name })}
                />
              ))}
        </div>
      </Section>

      <Section title="热门歌单" more={() => push({ name: 'explore' })}>
        <div className="grid">
          {(hot.data || []).slice(0, 18).map((p) => (
            <Card
              key={p.id}
              art={pic(p.coverImgUrl, 400)}
              title={p.name}
              sub={p.playCount ? playCount(p.playCount) : `${p.trackCount ?? 0} 首`}
              onClick={() => push({ name: 'playlist', id: p.id, title: p.name })}
              onPlay={() => playPlaylist(p.id)}
            />
          ))}
        </div>
      </Section>

      {!profile && (
        <div className="login-hint">
          <div>
            <div style={{ fontWeight: 600, fontSize: 14 }}>登录网易云音乐，同步你的歌单</div>
            <div style={{ color: 'var(--text-2)', fontSize: 12.5, marginTop: 3 }}>
              扫码即可登录，歌曲收藏与歌单会与手机端保持一致。
            </div>
          </div>
          <button className="btn primary" onClick={() => useLibrary.getState().setLoginOpen(true)}>
            扫码登录
          </button>
        </div>
      )}
    </div>
  );
}
