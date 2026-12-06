/* Smoke test for the main-process Netease client (no Electron needed). */
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const { Netease } = require('../electron/netease.cjs');

const dir = path.join(os.tmpdir(), 'kumone-api-test-' + process.pid);
fs.mkdirSync(dir, { recursive: true });
const net = new Netease(dir);

const pick = (t) => t && { id: t.id, name: t.name, ar: (t.ar || t.artists || []).map((a) => a.name).join('/'), fee: t.fee, lvl: t.level };

(async () => {
  const out = {};
  out.search = await net.search('周杰伦', 1, 3, 0).then((r) => (r.songs || []).map(pick)).catch((e) => 'ERR ' + e.message);
  out.suggest = await net.searchSuggest('晴天').catch((e) => 'ERR ' + e.message);
  out.defaultKeyword = await net.searchDefault().catch((e) => 'ERR ' + e.message);
  out.daily = await net.dailySongs().then((r) => ({ code: r?.code, n: (r?.data?.dailySongs || []).length, first: pick(r?.data?.dailySongs?.[0]) })).catch((e) => 'ERR ' + e.message);
  out.personalized = await net.personalized(3).then((r) => (r.result || []).map((p) => ({ id: p.id, name: p.name, n: p.trackCount }))).catch((e) => 'ERR ' + e.message);
  out.toplists = await net.toplists().then((r) => (r.list || []).slice(0, 3).map((p) => p.name)).catch((e) => 'ERR ' + e.message);
  out.newAlbums = await net.newAlbums(3, 0).then((r) => (r.albums || []).map((a) => a.name)).catch((e) => 'ERR ' + e.message);
  out.topArtists = await net.topArtists(3).then((r) => (r.list?.artists || []).map((a) => a.name)).catch((e) => 'ERR ' + e.message);
  out.playlist = await net.playlistDetail(3778678).then((r) => ({ name: r?.playlist?.name, n: r?.playlist?.tracks?.length, first: pick(r?.playlist?.tracks?.[0]) })).catch((e) => 'ERR ' + e.message);
  out.fm = await net.fm().then((r) => (r.data || []).map(pick)).catch((e) => 'ERR ' + e.message);
  out.detail = await net.songDetail([33894312]).then((r) => (r.songs || []).map(pick)).catch((e) => 'ERR ' + e.message);

  const id = out.detail?.[0]?.id || 33894312;
  out.url = await net.playableUrl(id, 'exhigh').then((r) => r && { level: r.level, br: r.br, type: r.type, host: new URL(r.url).host }).catch((e) => 'ERR ' + e.message);
  out.lyric = await net.lyric(id).then((r) => ({ hasLrc: Boolean(r?.lrc?.lyric), len: (r?.lrc?.lyric || '').length, head: (r?.lrc?.lyric || '').slice(0, 60) })).catch((e) => 'ERR ' + e.message);
  out.album = await net.album(32311).then((r) => ({ name: r?.album?.name, n: (r?.songs || []).length })).catch((e) => 'ERR ' + e.message);
  out.artist = await net.artist(6452).then((r) => ({ name: r?.artist?.name, n: (r?.hotSongs || []).length })).catch((e) => 'ERR ' + e.message);
  out.artistAlbums = await net.artistAlbums(6452, 3, 0).then((r) => (r.hotAlbums || []).map((a) => a.name)).catch((e) => 'ERR ' + e.message);
  out.comments = await net.comments(33894312, 2, 0).then((r) => ({ total: r?.total, first: r?.hotComments?.[0]?.content?.slice(0, 30) })).catch((e) => 'ERR ' + e.message);
  out.account = await net.account().then((p) => (p ? p.nickname : null)).catch((e) => 'ERR ' + e.message);

  console.log(JSON.stringify(out, null, 2));
  fs.rmSync(dir, { recursive: true, force: true });
})().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});
