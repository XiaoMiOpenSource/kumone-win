import type React from 'react';

type Bridge = { read: () => Promise<string>; write: (text: string) => Promise<boolean> };

function bridge(): Bridge | undefined {
  return (window as any).kumone?.clipboard as Bridge | undefined;
}

function selection(el: HTMLInputElement) {
  const start = el.selectionStart ?? 0;
  const end = el.selectionEnd ?? 0;
  return { start, end, text: el.value.slice(start, end) };
}

/**
 * Chromium's native clipboard commands never fire inside our frameless window,
 * so Cmd/Ctrl + C/X/V are handled here through the preload clipboard bridge.
 * `execCommand('insertText')` keeps React's controlled value in sync because
 * it dispatches a real `input` event.
 */
export function handleClipKeys(e: React.KeyboardEvent<HTMLInputElement>) {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  const b = bridge();
  if (!b) return;
  const key = e.key.toLowerCase();

  if (key === 'v') {
    e.preventDefault();
    void b.read().then((text) => {
      if (text) document.execCommand('insertText', false, text);
    });
    return;
  }

  if (key === 'c' || key === 'x') {
    const el = e.currentTarget;
    const { text } = selection(el);
    if (!text) return;
    e.preventDefault();
    void b.write(text);
    if (key === 'x') {
      if (!document.execCommand('delete')) document.execCommand('insertText', false, '');
    }
  }
}
