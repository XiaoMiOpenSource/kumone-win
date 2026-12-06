'use strict';
/**
 * Grey-track unblocking.
 *
 * Mirrors kumone's UnblockService / AudioSourceProvider design:
 *   pyncmd (direct id)  →  kugou  →  kuwo
 * with the same confidence matcher (title equality, ±5s duration, matching
 * version markers, first-artist containment).
 */
const http = require('http');
const https = require('https');
const crypto = require('crypto');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36';
const TIMEOUT = 4500;

function get(url, opts = {}) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('https:') ? https : http;
    const req = lib.get(
      url,
      {
        headers: {
          'User-Agent': opts.ua || UA,
          Accept: '*/*',
          ...(opts.headers || {}),
        },
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          resolve(get(new URL(res.headers.location, url).toString(), opts));
          return;
        }
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const body = Buffer.concat(chunks).toString('utf8');
          if (res.statusCode >= 400) {
            reject(Object.assign(new Error(`HTTP ${res.statusCode}`), { status: res.statusCode }));
            return;
          }
          resolve(body);
        });
      }
    );
    req.setTimeout(opts.timeout || TIMEOUT, () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

function post(url, body, opts = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const lib = u.protocol === 'https:' ? https : http;
    const req = lib.request(
      url,
      {
        method: 'POST',
        headers: {
          'User-Agent': opts.ua || UA,
          Accept: '*/*',
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
          ...(opts.headers || {}),
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          if (res.statusCode >= 400) {
            reject(Object.assign(new Error(`HTTP ${res.statusCode}`), { status: res.statusCode }));
            return;
          }
          resolve(text);
        });
      }
    );
    req.setTimeout(opts.timeout || TIMEOUT, () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    req.end(body);
  });
}

/* ── matcher (ports AudioSourceTrackMatcher) ───────────────── */

const VERSION_MARKERS = ['live', 'remix', '伴奏', 'dj', 'cover', '翻唱', 'instrumental', 'karaoke'];

function normalize(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]/gu, '');
}

function keyword(track) {
  return `${track.name || ''} ${track.artists?.[0]?.name || ''}`.trim();
}

function artistNames(value) {
  return String(value ?? '')
    .split(/[/&、,，;；]/)
    .map(normalize)
    .filter(Boolean);
}

function markerSet(value) {
  const n = normalize(value);
  return VERSION_MARKERS.filter((m) => n.includes(m)).sort().join('|');
}

function matches(track, { title, artist, durationMS }) {
  const expected = Number(track.duration) || 0;
  const dur = Number(durationMS) || 0;
  if (!(expected > 0 && dur > 0)) return false;
  if (Math.abs(dur - expected) > 5000) return false;
  if (normalize(title) !== normalize(track.name)) return false;
  if (markerSet(title) !== markerSet(track.name)) return false;
  const wanted = normalize(track.artists?.[0]?.name || '');
  if (!wanted) return false;
  return artistNames(artist).includes(wanted);
}

/* ── providers ─────────────────────────────────────────────── */

async function pyncmd(track) {
  const url = `https://music-api.gdstudio.xyz/api.php?types=url&source=netease&id=${encodeURIComponent(track.id)}&br=320`;
  let json;
  try {
    json = JSON.parse(await get(url, { timeout: 2600 }));
  } catch {
    return null;
  }
  const br = Number(json?.br);
  if (!(br > 0) || !json?.url) return null;
  return {
    source: 'pyncmd',
    label: 'pyncmd',
    url: String(json.url).replace(/^http:/, 'https:'),
    quality: br,
  };
}

async function kuwo(track) {
  const q = encodeURIComponent(keyword(track));
  const searchURL =
    `https://search.kuwo.cn/r.s?&correct=1&vipver=1&stype=comprehensive&encoding=utf8` +
    `&rformat=json&mobi=1&show_copyright_off=1&searchapi=6&all=${q}`;
  let json;
  try {
    json = JSON.parse(await get(searchURL, { timeout: 2000 }));
  } catch {
    return null;
  }
  const songs = json?.content?.[1]?.musicpage?.abslist || [];
  let rid = '';
  for (const item of songs.slice(0, 5)) {
    const candidate = String(item?.MUSICRID || '').split('_').pop();
    if (!candidate) continue;
    const dur = Number(item?.DURATION) || 0;
    if (
      matches(track, {
        title: item?.SONGNAME,
        artist: item?.ARTIST,
        durationMS: dur * 1000,
      })
    ) {
      rid = candidate;
      break;
    }
  }
  if (!rid) return null;
  const convertURL = `https://antiserver.kuwo.cn/anti.s?type=convert_url&format=mp3&response=url&rid=MUSIC_${rid}`;
  let text;
  try {
    text = await get(convertURL, { ua: 'okhttp/3.10.0', timeout: 2000 });
  } catch {
    return null;
  }
  const hit = text.match(/https?:\/\/[^\s$"]+/);
  if (!hit) return null;
  const url = hit[0];
  if (url.includes('/nf/resource/')) return null;
  return { source: 'kuwo', label: '酷我音乐', url, ref: { source: 'kuwo', rid } };
}

async function kugou(track) {
  const q = encodeURIComponent(keyword(track));
  const searchURL = `http://mobilecdn.kugou.com/api/v3/search/song?format=json&keyword=${q}&page=1&pagesize=10`;
  let json;
  try {
    json = JSON.parse(await get(searchURL, { timeout: 2000 }));
  } catch {
    return null;
  }
  const info = json?.data?.info || [];
  let hit = null;
  for (const item of info.slice(0, 5)) {
    if (!item?.hash) continue;
    const dur = Number(item?.duration) || 0;
    if (
      matches(track, {
        title: item?.songname,
        artist: item?.singername,
        durationMS: dur * 1000,
      })
    ) {
      hit = { hash: item.hash, album: String(item.album_id ?? 0) };
      break;
    }
  }
  if (!hit) return null;
  const key = crypto.createHash('md5').update(`${hit.hash}kgcloudv2`).digest('hex');
  const streamURL =
    `https://trackercdn.kugou.com/i/v2/?key=${key}&hash=${hit.hash}` +
    `&appid=1005&pid=2&cmd=25&behavior=play&album_id=${hit.album}`;
  let json2;
  try {
    json2 = JSON.parse(await get(streamURL, { timeout: 2000 }));
  } catch {
    json2 = null;
  }
  let url = Array.isArray(json2?.url) ? json2.url[0] : '';
  if (!url) {
    // v2 signing is intermittently rejected; the mobile playInfo endpoint
    // still serves free tracks.
    try {
      const info2 = JSON.parse(
        await get(`https://m.kugou.com/app/i/getSongInfo.php?cmd=playInfo&hash=${hit.hash}`, {
          ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X)',
          headers: { Referer: 'https://m.kugou.com/' },
          timeout: 2000,
        })
      );
      url = info2?.url || '';
    } catch {
      url = '';
    }
  }
  if (!url) return null;
  return { source: 'kugou', label: '酷狗音乐', url, ref: { source: 'kugou', hash: hit ? hit.hash : '' } };
}

async function qq(track) {
  const q = encodeURIComponent(keyword(track));
  const searchURL =
    `https://c.y.qq.com/soso/fcgi-bin/client_search_cp?p=1&n=8&w=${q}` +
    `&format=json&new_json=1&cr=1`;
  let json;
  try {
    json = JSON.parse(await get(searchURL, { headers: { Referer: 'https://y.qq.com/' }, timeout: 2000 }));
  } catch {
    return null;
  }
  const list = json?.data?.song?.list || [];
  let hit = null;
  for (const item of list) {
    const singer = (item?.singer || []).map((s) => s?.name).filter(Boolean).join('/');
    if (
      matches(track, {
        title: item?.name ?? item?.title,
        artist: singer,
        durationMS: (Number(item?.interval) || 0) * 1000,
      })
    ) {
      hit = item;
      break;
    }
  }
  if (!hit) return null;
  const mid = hit.mid || hit.songmid;
  if (!mid) return null;
  const body = {
    req_0: {
      module: 'vkey.GetVkeyServer',
      method: 'CgiGetVkey',
      param: {
        guid: '10000',
        songmid: [mid],
        songtype: [0],
        uin: '0',
        loginflag: 1,
        platform: '20',
      },
    },
    comm: { uin: 0, format: 'json', ct: 24, cv: 0 },
  };
  let vkey;
  try {
    vkey = JSON.parse(
      await post('https://u.y.qq.com/cgi-bin/musicu.fcg', JSON.stringify(body), {
        headers: { Referer: 'https://y.qq.com/' },
        timeout: 2000,
      })
    );
  } catch {
    return null;
  }
  const info = vkey?.req_0?.data?.midurlinfo?.[0];
  const purl = info?.purl || '';
  if (!purl) return null;
  const sip = (vkey?.req_0?.data?.sip || [])[0] || 'https://dl.stream.qqmusic.qq.com/';
  return {
    source: 'qq',
    label: 'QQ 音乐',
    ref: { source: 'qq', mid, albumMid },
    url: /^https?:/.test(purl) ? purl : sip.replace(/^http:/, 'https:') + purl,
  };
}

const PROVIDERS = { pyncmd, kuwo, qq, kugou };
const ORDER = ['pyncmd', 'kuwo', 'qq', 'kugou'];

/** Resolve a grey track against the enabled third-party sources.
 *
 * pyncmd answers by nanoid in one shot, so it runs first; the search-based
 * providers share the same confidence matcher and run concurrently, picking
 * the highest-priority hit instead of paying each timeout in series.
 */
async function resolve(track, options = {}) {
  if (!track || !track.id) return null;
  const enabled = (options.sources || ORDER).filter((id) => PROVIDERS[id]);
  if (!enabled.length) return null;
  const settled = await Promise.all(
    enabled.map((id) =>
      PROVIDERS[id](track)
        .then((hit) => ({ id, hit: hit && hit.url ? hit : null }))
        .catch(() => ({ id, hit: null }))
    )
  );
  for (const id of enabled) {
    const row = settled.find((x) => x.id === id);
    if (row && row.hit) return { ...row.hit, attempted: [...enabled] };
  }
  return null;
}

module.exports = { resolve, matches, normalize, keyword, get, post, PROVIDERS, ORDER };
module.exports.get = get;
module.exports.post = post;
