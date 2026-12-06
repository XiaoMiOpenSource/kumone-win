import React from 'react';
import { createPortal } from 'react-dom';
import { Play, Pause, Check } from 'lucide-react';

/* ── slider ─────────────────────────────────────────────────── */
interface SliderProps {
  value: number;
  max: number;
  onChange?: (v: number) => void;
  onCommit?: (v: number) => void;
  disabled?: boolean;
  className?: string;
  showKnob?: boolean;
}

export function Slider({ value, max, onChange, onCommit, disabled, className, showKnob = true }: SliderProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = React.useState(false);
  const [preview, setPreview] = React.useState<number | null>(null);

  const ratio = max > 0 ? Math.min(1, Math.max(0, (preview ?? value) / max)) : 0;

  const posToValue = (clientX: number) => {
    const el = ref.current;
    if (!el || max <= 0) return 0;
    const rect = el.getBoundingClientRect();
    const r = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    return r * max;
  };

  const onDown = (e: React.PointerEvent) => {
    if (disabled) return;
    ref.current?.setPointerCapture?.(e.pointerId);
    const v = posToValue(e.clientX);
    setDragging(true);
    setPreview(v);
    onChange?.(v);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    const v = posToValue(e.clientX);
    setPreview(v);
    onChange?.(v);
  };
  const finish = (e: React.PointerEvent) => {
    if (!dragging) return;
    const v = posToValue(e.clientX);
    setDragging(false);
    setPreview(null);
    onCommit?.(v);
  };
  const step = max / 20;

  return (
    <div
      ref={ref}
      className={`slider${dragging ? ' dragging' : ''}${className ? ' ' + className : ''}`}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.round(value)}
      aria-disabled={disabled || undefined}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={finish}
      onPointerCancel={() => {
        setDragging(false);
        setPreview(null);
      }}
      onKeyDown={(e) => {
        if (disabled) return;
        const dir = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
        if (!dir) return;
        e.preventDefault();
        const v = Math.min(max, Math.max(0, (preview ?? value) + dir * step));
        onChange?.(v);
        onCommit?.(v);
      }}
      style={disabled ? { opacity: 0.4, pointerEvents: 'none' } : undefined}
    >
      <div className="slider-track">
        <div className="slider-fill" style={{ width: `${ratio * 100}%` }} />
      </div>
      {showKnob && <div className="slider-knob" style={{ left: `${ratio * 100}%` }} />}
    </div>
  );
}

/* ── spinner / empty ────────────────────────────────────────── */
export function Spinner({ size = 18 }: { size?: number }) {
  return <span className="spinner" style={{ width: size, height: size }} />;
}

export function LoadingBlock({ label }: { label?: string }) {
  return (
    <div className="loading-block">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--text-3)', fontSize: 13 }}>
        <Spinner />
        {label ?? '载入中'}
      </div>
    </div>
  );
}

export function Empty({ children, icon }: { children: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="empty">
      {icon}
      <div>{children}</div>
    </div>
  );
}

/* ── card ───────────────────────────────────────────────────── */
interface CardProps {
  art?: string;
  title: string;
  sub?: React.ReactNode;
  round?: boolean;
  onClick?: () => void;
  onPlay?: () => void;
}

export function Card({ art, title, sub, round, onClick, onPlay }: CardProps) {
  return (
    <button className={`card${round ? ' artist-card' : ''}`} onClick={onClick} title={title}>
      <div className="card-art">
        {art ? <img src={art} alt="" loading="lazy" draggable={false} /> : null}
        {onPlay && (
          <span
            className="play-badge"
            role="button"
            onClick={(e) => {
              e.stopPropagation();
              onPlay();
            }}
          >
            <Play size={15} fill="currentColor" strokeWidth={0} style={{ marginLeft: 2 }} />
          </span>
        )}
      </div>
      <div className="card-title">{title}</div>
      {sub != null && <div className="card-sub">{sub}</div>}
    </button>
  );
}

export function CardSkeleton() {
  return (
    <div className="card" style={{ pointerEvents: 'none' }}>
      <div className="card-art skeleton" />
      <div className="skeleton" style={{ height: 12, marginTop: 10, width: '80%', borderRadius: 4 }} />
      <div className="skeleton" style={{ height: 10, marginTop: 6, width: '52%', borderRadius: 4 }} />
    </div>
  );
}

/* ── play button (round, apple-like) ────────────────────────── */
export function PlayButton({ playing, onClick, size = 46, disabled }: { playing: boolean; onClick: () => void; size?: number; disabled?: boolean }) {
  return (
    <button
      className="pb-play"
      onClick={onClick}
      disabled={disabled}
      style={{ width: size, height: size }}
      title={playing ? '暂停' : '播放'}
    >
      {playing ? (
        <Pause size={Math.round(size * 0.42)} fill="currentColor" strokeWidth={0} />
      ) : (
        <Play size={Math.round(size * 0.42)} fill="currentColor" strokeWidth={0} style={{ marginLeft: size * 0.05 }} />
      )}
    </button>
  );
}

/* ── popover menu ───────────────────────────────────────────── */
interface PopMenuProps {
  x: number;
  y: number;
  items: ({ label: string; onClick?: () => void; icon?: React.ReactNode; danger?: boolean; divider?: boolean; disabled?: boolean; checked?: boolean } | null)[];
  onClose: () => void;
}

export function PopMenu({ x, y, items, onClose }: PopMenuProps) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [pos, setPos] = React.useState({ x, y });

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const nx = Math.min(x, window.innerWidth - r.width - 8);
    const ny = Math.min(y, window.innerHeight - r.height - 8);
    setPos({ x: Math.max(8, nx), y: Math.max(8, ny) });
  }, [x, y]);

  React.useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return createPortal(
    <div
      ref={ref}
      className="popmenu"
      style={{ left: pos.x, top: pos.y }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map((item, i) =>
        !item ? null : item.divider ? (
          <div key={i} className="popmenu-sep" />
        ) : (
          <button
            key={i}
            className={`popmenu-item${item.danger ? ' danger' : ''}`}
            disabled={item.disabled}
            onClick={() => {
              item.onClick?.();
              onClose();
            }}
          >
            {item.checked ? <Check size={14} /> : item.icon}
            <span>{item.label}</span>
          </button>
        )
      )}
    </div>,
    document.body
  );
}

/* ── toast ──────────────────────────────────────────────────── */
export function Toast({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <div className="toast" key={text}>
      {text}
    </div>
  );
}
