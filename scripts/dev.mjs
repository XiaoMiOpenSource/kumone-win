import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { connect } from 'node:net';
import path from 'node:path';
import process from 'node:process';

const require = createRequire(import.meta.url);
const electronPath = require('electron');
const root = path.resolve(import.meta.dirname, '..');
const port = 5178;

const vite = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(port)], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, NODE_ENV: 'development' },
});

function waitForPort(timeoutMs = 30000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const socket = connect({ port, host: '127.0.0.1' });
      socket.once('connect', () => {
        socket.destroy();
        resolve(true);
      });
      socket.once('error', () => {
        socket.destroy();
        if (Date.now() - started > timeoutMs) reject(new Error('vite did not start'));
        else setTimeout(attempt, 250);
      });
    };
    attempt();
  });
}

await waitForPort();

const electron = spawn(electronPath, ['.'], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, KUMONE_DEV_URL: `http://127.0.0.1:${port}`, ELECTRON_ENABLE_LOGGING: '1' },
});

const shutdown = () => {
  try {
    electron.kill();
  } catch {}
  try {
    vite.kill();
  } catch {}
  process.exit(0);
};

electron.on('exit', shutdown);
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
