import React from 'react';
import { api, pic } from '../lib/api';
import { useAsync } from '../lib/hooks';
import { Card, CardSkeleton, Empty } from '../components/ui';
import { useNav } from '../lib/store';
import { playCount } from '../lib/format';
import { playPlaylist } from '../lib/actions';

const CATS = ['全部', '华语', '流行', '摇滚', '民谣', '电子', '说唱', '爵士', '古典', '轻音乐', '影视原声', 'ACG', '国风', '治愈', '夜晚', '运动', '学习', '工作'];

export function Explore() {
  const push = useNav((s) => s.push);
  const [cat, setCat] = React.useState('全部');
  const [page, setPage] = React.useState(0);
  const [items, setItems] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [done, setDone] = React.useState(false);
  const seq = React.useRef(0);

  React.useEffect(() => {
    const id = ++seq.current;
    setLoading(true);
    setItems([]);
    setDone(false);
    setPage(0);
    api
      .explore(cat, 60, 0)
      .then((list) => {
        if (id !== seq.current) return;
        setItems(list);
        setDone(list.length < 60);
        setLoading(false);
      })
      .catch(() => id === seq.current && setLoading(false));
  }, [cat]);

  const loadMore = async () => {
    const id = seq.current;
    const next = page + 1;
    setLoading(true);
    try {
      const list = await api.explore(cat, 60, next * 60);
      if (id !== seq.current) return;
      setItems((prev) => [...prev, ...list.filter((p) => !prev.some((x) => x.id === p.id))]);
      setPage(next);
      setDone(list.length < 60);
    } catch {
      /* 网络抖动时保留已有列表，用户可再次点击 */
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-title">发现</div>
          <div className="page-sub">按风格与场景浏览歌单</div>
        </div>
      </div>

      <div className="chip-row" style={{ marginBottom: 22 }}>
        {CATS.map((c) => (
          <button key={c} className={`chip${cat === c ? ' active' : ''}`} onClick={() => setCat(c)}>
            {c}
          </button>
        ))}
      </div>

      <div className="grid">
        {items.map((p) => (
          <Card
            key={p.id}
            art={pic(p.coverImgUrl, 400)}
            title={p.name}
            sub={p.playCount ? playCount(p.playCount) : `${p.trackCount ?? 0} 首`}
            onClick={() => push({ name: 'playlist', id: p.id, title: p.name })}
            onPlay={() => playPlaylist(p.id)}
          />
        ))}
        {loading && items.length === 0 && Array.from({ length: 12 }).map((_, i) => <CardSkeleton key={i} />)}
      </div>

      {!loading && items.length === 0 && <Empty>这个分类下暂时没有歌单</Empty>}

      {items.length > 0 && !done && (
        <div style={{ display: 'flex', justifyContent: 'center', marginTop: 26 }}>
          <button className="btn" onClick={loadMore} disabled={loading}>
            {loading ? '加载中…' : '加载更多'}
          </button>
        </div>
      )}
    </div>
  );
}
