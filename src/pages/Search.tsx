import React from 'react';
import { Search as SearchIcon, X, Flame } from 'lucide-react';
import { api, pic, normalizeTrack, normalizeAlbum, normalizeArtist, normalizePlaylist } from '../lib/api';
import { useDebounced } from '../lib/hooks';
import { useNav, usePlayer } from '../lib/store';
import { TrackList } from '../components/TrackList';
import { Card, CardSkeleton, Empty, LoadingBlock } from '../components/ui';
import { playCount } from '../lib/format';
import { playPlaylist } from '../lib/actions';
import { handleClipKeys } from '../lib/clip';

const TABS = [
  { key: 1, label: '单曲' },
  { key: 10, label: '专辑' },
  { key: 100, label: '歌手' },
  { key: 1000, label: '歌单' },
];

export function SearchPage({ initial }: { initial?: string }) {
  const push = useNav((s) => s.push);
  const playQueue = usePlayer((s) => s.playQueue);
  const [kw, setKw] = React.useState(initial || '');
  const debounced = useDebounced(kw, 300);
  const [type, setType] = React.useState(1);
  const [res, setRes] = React.useState<any>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [hot, setHot] = React.useState<string>('');
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    api.defaultKeyword().then(setHot).catch(() => {});
  }, []);

  React.useEffect(() => {
    inputRef.current?.focus();
  }, []);

  React.useEffect(() => {
    setKw(initial || '');
  }, [initial]);

  React.useEffect(() => {
    const q = debounced.trim();
    setRes(null);
    setErr(null);
    if (!q) {
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    api
      .search(q, type, 50, 0)
      .then((r) => {
        if (alive) setRes(r);
      })
      .catch((e: any) => {
        if (alive) setErr(e?.message || '搜索失败，请稍后再试');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [debounced, type]);

  const songs = React.useMemo(() => (res?.songs || []).map(normalizeTrack).filter((t: any) => t.id), [res]);
  const albums = React.useMemo(() => (res?.albums || []).map(normalizeAlbum), [res]);
  const artists = React.useMemo(() => (res?.artists || []).map(normalizeArtist), [res]);
  const playlists = React.useMemo(() => (res?.playlists || []).map(normalizePlaylist), [res]);

  const submit = () => {
    const q = kw.trim();
    if (q) push({ name: 'search', query: q, title: q });
  };

  const hasQuery = Boolean(debounced.trim());

  return (
    <div className="page">
      <div className="search-hero">
        <div className="big-search">
          <SearchIcon size={17} style={{ color: 'var(--text-3)' }} />
          <input
            ref={inputRef}
            value={kw}
            onChange={(e) => setKw(e.target.value)}
            onKeyDown={(e) => {
            handleClipKeys(e);
            if (e.key === 'Enter') submit();
          }}
            placeholder="搜索歌曲、歌手、专辑或歌单"
            spellCheck={false}
          />
          {kw && (
            <button className="icon-btn" onClick={() => setKw('')} style={{ width: 24, height: 24 }}>
              <X size={14} />
            </button>
          )}
        </div>

        {!hasQuery && hot && (
          <button className="suggest-item" onClick={() => setKw(hot)} style={{ width: 'fit-content' }}>
            <Flame size={14} style={{ color: 'var(--accent)' }} />
            热门搜索：{hot}
          </button>
        )}
      </div>

      {!hasQuery ? (
        <Empty icon={<SearchIcon size={26} />}>输入关键词开始搜索</Empty>
      ) : (
        <>
          <div className="tabs">
            {TABS.map((t) => (
              <button key={t.key} className={`tab${type === t.key ? ' active' : ''}`} onClick={() => setType(t.key)}>
                {t.label}
              </button>
            ))}
          </div>

          {loading && !res && <LoadingBlock label="搜索中" />}
          {err && !loading && <Empty icon={<X size={22} />}>{err}</Empty>}

          {type === 1 && !err && (
            songs.length ? (
              <TrackList tracks={songs} onPlay={(i) => playQueue(songs, i)} />
            ) : (
              !loading && <Empty>没有找到相关单曲</Empty>
            )
          )}

          {type === 10 && (
            <div className="grid">
              {albums.map((a: any) => (
                <Card
                  key={a.id}
                  art={pic(a.picUrl, 400)}
                  title={a.name}
                  sub={a.artists.map((x: any) => x.name).join(' / ')}
                  onClick={() => push({ name: 'album', id: a.id, title: a.name })}
                />
              ))}
              {loading && Array.from({ length: 10 }).map((_, i) => <CardSkeleton key={i} />)}
              {!loading && !err && albums.length === 0 && <Empty>没有找到相关专辑</Empty>}
            </div>
          )}

          {type === 100 && (
            <div className="grid">
              {artists.map((a: any) => (
                <Card
                  key={a.id}
                  art={pic(a.picUrl, 400)}
                  title={a.name}
                  sub={a.albumSize ? `${a.albumSize} 张专辑` : '歌手'}
                  round
                  onClick={() => push({ name: 'artist', id: a.id, title: a.name })}
                />
              ))}
              {loading && Array.from({ length: 10 }).map((_, i) => <CardSkeleton key={i} />)}
              {!loading && !err && artists.length === 0 && <Empty>没有找到相关歌手</Empty>}
            </div>
          )}

          {type === 1000 && (
            <div className="grid">
              {playlists.map((p: any) => (
                <Card
                  key={p.id}
                  art={pic(p.coverImgUrl, 400)}
                  title={p.name}
                  sub={p.playCount ? playCount(p.playCount) : `${p.trackCount ?? 0} 首`}
                  onClick={() => push({ name: 'playlist', id: p.id, title: p.name })}
                  onPlay={() => playPlaylist(p.id)}
                />
              ))}
              {loading && Array.from({ length: 10 }).map((_, i) => <CardSkeleton key={i} />)}
              {!loading && !err && playlists.length === 0 && <Empty>没有找到相关歌单</Empty>}
            </div>
          )}
        </>
      )}
    </div>
  );
}
