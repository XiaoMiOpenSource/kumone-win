import type React from 'react';

const INTERACTIVE =
  'button, input, textarea, select, a, [role="button"], [role="slider"], .search-field, .traffic, .nav-arrows, .pb-actions, .immersive-controls';

function isInteractive(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  if (!el || typeof el.closest !== 'function') return true;
  return Boolean(el.closest(INTERACTIVE));
}

/** Drag the window with the mouse: parent drag regions swallow clicks on any
 *  Electron build we have tested, so the header drags in JS instead. */
export function startWindowDrag(e: React.PointerEvent) {
  if (e.button !== 0) return;
  if (isInteractive(e.target)) return;
  const bridge = window.kumone?.win;
  if (!bridge?.dragStart) return;
  e.preventDefault();
  bridge.dragStart();
  const stop = () => {
    bridge.dragEnd();
    window.removeEventListener('pointerup', stop);
    window.removeEventListener('pointercancel', stop);
  };
  window.addEventListener('pointerup', stop);
  window.addEventListener('pointercancel', stop);
}

export function onHeaderDoubleClick(e: React.MouseEvent) {
  if (isInteractive(e.target)) return;
  window.kumone?.win.maximize();
}
