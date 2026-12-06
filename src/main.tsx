import React from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import App from './App';
import { LyricsWindow } from './LyricsWindow';

const params = new URLSearchParams(window.location.search);
const isLyrics = params.get('mode') === 'lyrics';

if (isLyrics) {
  document.documentElement.dataset.mode = 'lyrics';
  document.body.classList.add('lyrics-mode');
}

const root = createRoot(document.getElementById('root')!);
root.render(isLyrics ? <LyricsWindow /> : <App />);
