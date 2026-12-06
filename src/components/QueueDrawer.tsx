import React from 'react';
import { X, Trash2, Play } from 'lucide-react';
import { usePlayer, useUi } from '../lib/store';
import { pic } from '../lib/api';
import { joinArtists } from '../lib/format';

export function QueueDrawer() {
  const queueOpen = useUi((s) => s.queueOpen);
  const setQueueOpen = useUi((s) => s.setQueueOpen);
  const queue = usePlayer((s) => s.queue);
  const index = usePlayer((s) => s.index);

  if (!queueOpen) return null;

  return (
    <div className="drawer">
      <div className="drawer-head">
        <div className="drawer-title">播放队列</div>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 2 }}>
          <button className="icon-btn" onClick={() => usePlayer.getState().clearQueue()} title="清空">
            <Trash2 size={15} />
          </button>
          <button className="icon-btn" onClick={() => setQueueOpen(false)} title="关闭">
            <X size={16} />
          </button>
        </div>
      </div>
      <div className="drawer-list">
        {queue.length === 0 && (
          <div className="empty" style={{ padding: '40px 12px' }}>
            队列是空的
          </div>
        )}
        {queue.map((t, i) => (
          <div
            key={`${t.id}-${i}`}
            className={`q-item${index === i ? ' active' : ''}`}
            onClick={() => usePlayer.getState().playNow(t, queue, i)}
          >
            <img
              src={pic(t.picUrl || t.album?.picUrl, 64)}
              alt=""
              style={{ width: 34, height: 34, borderRadius: 6, objectFit: 'cover' }}
            />
            <div style={{ minWidth: 0, flex: 1, textAlign: 'left' }}>
              <div className="q-title">{t.name}</div>
              <div className="q-sub">{joinArtists(t.artists)}</div>
            </div>
            {index === i ? <Play size={13} fill="currentColor" strokeWidth={0} /> : null}
            <button
              className="icon-btn"
              style={{ width: 24, height: 24 }}
              title="从队列移除"
              onClick={(e) => {
                e.stopPropagation();
                usePlayer.getState().removeFromQueue(i);
              }}
            >
              <X size={13} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
