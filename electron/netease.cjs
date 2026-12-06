'use strict';
/**
 * Cloud music client core.
 * eapi transport: AES-128-ECB("path-36cd479b6b5-payload-36cd479b6b5-md5") with a fixed key,
 * posted to interface.music.163.com. Cookies are kept in a JSON file next to the app data.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const EAPI_KEY = 'e82ckenh8dichen8';
const API_HOST = 'https://interface.music.163.com';
const WEB_HOST = 'https://music.163.com';
const UA = 'NeteaseMusic 9.0.90/5038 (iPhone; iOS 16.2; zh_CN)';
const WEB_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36';

const md5 = (s) => crypto.createHash('md5').update(s, 'utf8').digest('hex');

function aesEcbHex(text, key) {
  const cipher = crypto.createCipheriv('aes-128-ecb', Buffer.from(key, 'utf8'), null);
  cipher.setAutoPadding(true);
  return Buffer.concat([cipher.update(Buffer.from(text, 'utf8')), cipher.final()])
    .toString('hex')
    .toUpperCase();
}

function encryptEapi(apiPath, payloadText) {
  const digest = md5(`nobody${apiPath}use${payloadText}md5forencrypt`);
  const raw = `${apiPath}-36cd479b6b5-${payloadText}-36cd479b6b5-${digest}`;
  return aesEcbHex(raw, EAPI_KEY);
}

function parseCookieLine(line) {
  const first = String(line).split(';')[0];
  const i = first.indexOf('=');
  if (i <= 0) return null;
  return [first.slice(0, i).trim(), first.slice(i + 1).trim()];
}

class Netease {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.cookieFile = path.join(dataDir, 'cookies.json');
    this.deviceFile = path.join(dataDir, 'device-id');
    this.cookies = {};
    this.readCookies();
    this.deviceId = this.readDeviceId();
  }

  readCookies() {
    try {
      const raw = fs.readFileSync(this.cookieFile, 'utf8');
      const obj = JSON.parse(raw);
      if (obj && typeof obj === 'object') this.cookies = obj;
    } catch {
      this.cookies = {};
    }
  }

  saveCookies() {
    try {
      fs.mkdirSync(this.dataDir, { recursive: true });
      fs.writeFileSync(this.cookieFile, JSON.stringify(this.cookies, null, 2));
    } catch {
      /* keep the session in memory */
    }
  }

  readDeviceId() {
    try {
      const id = fs.readFileSync(this.deviceFile, 'utf8').trim();
      if (/^[0-9A-Fa-f]{52}$/.test(id)) return id;
    } catch {
      /* generate */
    }
    const hex = '0123456789ABCDEF';
    let id = '';
    for (let i = 0; i < 52; i += 1) id += hex[crypto.randomInt(16)];
    try {
      fs.mkdirSync(this.dataDir, { recursive: true });
      fs.writeFileSync(this.deviceFile, id);
    } catch {
      /* ignore */
    }
    return id;
  }

  get loggedIn() {
    return Boolean(this.cookies.MUSIC_U);
  }

  headerCookie(extra = {}) {
    const all = { ...extra };
    for (const [k, v] of Object.entries(this.cookies)) if (all[k] == null) all[k] = v;
    return Object.entries(all)
      .filter(([, v]) => v != null && v !== '')
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }

  absorbSetCookies(list) {
    if (!list || !list.length) return;
    let changed = false;
    for (const line of list) {
      const pair = parseCookieLine(line);
      if (!pair) continue;
      const [k, v] = pair;
      if (!v || v === '""') continue;
      if (this.cookies[k] !== v) {
        this.cookies[k] = v;
        changed = true;
      }
    }
    if (changed) this.saveCookies();
  }

  async eapi(apiPath, payload = {}) {
    const now = Date.now() / 1000;
    const header = {
      osver: 'Microsoft-Windows-10-Professional-build-19045-64bit',
      deviceId: this.deviceId,
      os: 'pc',
      appver: '3.1.17.204416',
      versioncode: '140',
      mobilename: '',
      buildver: String(Math.floor(now)),
      resolution: '1920x1080',
      channel: 'netease',
      requestId: `${Math.floor(now * 1000)}_${String(Math.floor(now * 1e6)).slice(-4)}`,
      __csrf: this.cookies.__csrf || '',
    };
    if (this.cookies.MUSIC_U) header.MUSIC_U = this.cookies.MUSIC_U;
    if (this.cookies.NMTID) header.NMTID = this.cookies.NMTID;

    const body = { ...payload, header, e_r: false };
    const text = JSON.stringify(body);
    const params = encryptEapi(`/api${apiPath}`, text);

    const res = await fetch(`${API_HOST}/eapi${apiPath}`, {
      method: 'POST',
      headers: {
        'User-Agent': UA,
        Referer: WEB_HOST,
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: '*/*',
        'Accept-Language': 'zh-CN,zh-Hans;q=0.9',
        Origin: WEB_HOST,
        Cookie: this.headerCookie(header),
      },
      body: `params=${encodeURIComponent(params)}`,
    });

    const setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    this.absorbSetCookies(setCookies);

    const raw = await res.text();
    if (!res.ok) {
      const err = new Error(`网络错误 (${res.status})`);
      err.code = res.status;
      throw err;
    }
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      const err = new Error('数据解析失败');
      err.code = -2;
      throw err;
    }
    if (data && typeof data.code === 'number' && data.code !== 200) {
      const err = new Error(data.message || data.msg || `接口错误 (${data.code})`);
      err.code = data.code;
      err.payload = data;
      throw err;
    }
    return data;
  }

  /** Plain web API, for the few endpoints eapi refuses. */
  async web(apiPath, form = {}) {
    const body = new URLSearchParams(form).toString();
    const res = await fetch(`${WEB_HOST}/api${apiPath}`, {
      method: 'POST',
      headers: {
        'User-Agent': WEB_UA,
        Referer: `${WEB_HOST}/`,
        'Content-Type': 'application/x-www-form-urlencoded',
        Cookie: this.headerCookie(),
      },
      body,
    });
    this.absorbSetCookies(typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : []);
    if (!res.ok) {
      throw Object.assign(new Error(`请求失败 (${res.status})`), { code: res.status });
    }
    const raw = await res.text();
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      throw Object.assign(new Error('数据解析失败'), { code: -2 });
    }
    if (data.code && data.code !== 200) {
      throw Object.assign(new Error(data.message || `接口错误 (${data.code})`), { code: data.code, payload: data });
    }
    return data;
  }

  // ── auth ────────────────────────────────────────────────────────────────
  async qrKey() {
    const data = await this.eapi('/login/qrcode/unikey', { type: 3 });
    return { key: data.unikey, url: `https://music.163.com/login?codekey=${data.unikey}` };
  }

  async qrCheck(key) {
    const data = await this.eapi('/login/qrcode/client/login', { key, type: 3 });
    return {
      code: data.code,
      message: data.message,
      nickname: data.nickname,
      avatar: data.avatar,
      loggedIn: this.loggedIn,
    };
  }

  async logout() {
    try {
      await this.eapi('/logout');
    } catch {
      /* ignore */
    }
    for (const key of ['MUSIC_U', 'MUSIC_A', '__csrf', '__remember_me', 'NMTID']) delete this.cookies[key];
    this.saveCookies();
    return true;
  }

  setCookieString(raw) {
    for (const part of String(raw).split(';;')) {
      const pair = parseCookieLine(part);
      if (pair) this.cookies[pair[0]] = pair[1];
    }
    this.saveCookies();
  }

  // ── account / library ──────────────────────────────────────────────────
  async account() {
    if (!this.loggedIn) return null;
    const data = await this.eapi('/nuser/account/get');
    return data.profile || null;
  }

  async userPlaylists(uid, limit = 2000, offset = 0) {
    const data = await this.eapi('/user/playlist', { uid, limit, offset, includeVideo: true });
    return data.playlist || [];
  }

  async likedIds(uid) {
    const data = await this.eapi('/song/like/get', { uid });
    return data.ids || [];
  }

  async likeTrack(id, like) {
    return this.eapi('/radio/like', { alg: 'itembased', trackId: String(id), like: like ? 'true' : 'false', time: '3' });
  }

  async artistSub(id, on = true) {
    return this.eapi('/artist/sub', {
      artistId: String(id),
      artistIds: JSON.stringify([String(id)]),
      t: on ? 1 : 0,
    });
  }

  async recent(limit = 300) {
    const data = await this.eapi('/play-record/song/list', { limit });
    return ((data.data && data.data.list) || []).map((r) => r.song).filter(Boolean);
  }

  // ── discovery ──────────────────────────────────────────────────────────
  async dailySongs() {
    const data = await this.eapi('/v3/discovery/recommend/songs');
    return (data.data && data.data.dailySongs) || [];
  }

  async personalized(limit = 30) {
    const data = await this.eapi('/personalized/playlist', { limit, total: true, n: 1000 });
    return data.result || [];
  }

  async radar() {
    const data = await this.eapi('/v1/discovery/recommend/resource');
    return data.recommend || [];
  }

  async toplists() {
    const data = await this.eapi('/toplist');
    return data.list || [];
  }

  async newAlbums(limit = 30, offset = 0, area = 'ALL') {
    const data = await this.eapi('/album/new', { area, limit, offset, total: true });
    return data.albums || [];
  }

  async topArtists(limit = 30) {
    const data = await this.eapi('/toplist/artist', { type: 1, limit, offset: 0, total: true });
    return ((data.list && data.list.artists) || []).slice(0, limit);
  }

  async topPlaylists(cat = '全部', limit = 60, offset = 0, order = 'hot') {
    const data = await this.eapi('/playlist/list', { cat, order, limit, offset, total: true });
    return data.playlists || [];
  }

  async fm() {
    const data = await this.eapi('/v1/radio/get');
    return data.data || [];
  }

  async fmTrash(id) {
    return this.eapi('/radio/trash/add', { alg: 'RT', songId: String(id), time: '25' });
  }

  // ── playlist / song ────────────────────────────────────────────────────
  async playlistDetail(id) {
    return this.eapi('/v6/playlist/detail', { id, n: 100000, s: 8 });
  }

  async songDetail(ids) {
    const c = `[${ids.map((id) => `{"id":${id}}`).join(',')}]`;
    return this.eapi('/v3/song/detail', { c });
  }

  /** Bit rate the legacy route understands, one per quality name. */
  static LEVEL_BR = { standard: 128000, higher: 192000, exhigh: 320000, lossless: 999000, hires: 1999000, sky: 1999000 };

  async songUrlV1(ids, level = 'exhigh') {
    const payload = { ids: `[${ids.join(',')}]`, level, encodeType: 'flac' };
    if (level === 'sky') payload.immerseType = 'c51';
    const data = await this.eapi('/song/enhance/player/url/v1', payload);
    return data.data || [];
  }

  /**
   * The `v1` route answers with a named quality but the service rate-limits it
   * hard (-460 "network risk"), so ask it once, and when it refuses fall back
   * to the legacy route which takes a bit rate and answers the same question.
   * Once refused, stay on the legacy route for ten minutes instead of burning
   * requests against the limiter.
   */
  async songUrl(ids, level = 'exhigh') {
    const now = Date.now();
    if (!(this.legacyUrlUntil && now < this.legacyUrlUntil)) {
      try {
        const list = await this.songUrlV1(ids, level);
        if (list.some((item) => item && item.url)) return list;
      } catch {
        this.legacyUrlUntil = now + 10 * 60 * 1000;
      }
    }
    try {
      const br = Netease.LEVEL_BR[level] || 320000;
      const data = await this.eapi('/song/enhance/player/url', { ids: `[${ids.join(',')}]`, br, encodeType: 'flac' });
      return data.data || [];
    } catch {
      return [];
    }
  }

  async lyric(id) {
    // The legacy web endpoint still returns plain LRC; the eapi v1 route has
    // started returning rich-text JSON for some tracks.
    try {
      const qs = new URLSearchParams({ lv: '-1', kv: '-1', tv: '-1', rv: '-1', id: String(id) });
      const res = await fetch(`${WEB_HOST}/api/song/lyric?${qs}`, {
        headers: { 'User-Agent': WEB_UA, Referer: `${WEB_HOST}/`, Cookie: this.headerCookie() },
      });
      this.absorbSetCookies(typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : []);
      const data = await res.json();
      if (data && data.code === 200 && data.lrc && typeof data.lrc.lyric === 'string' && data.lrc.lyric) return data;
    } catch {
      /* fall through to eapi */
    }
    const data = await this.eapi('/song/lyric/v1', {
      id,
      cp: false,
      lv: 0,
      kv: 0,
      tv: 0,
      rv: 0,
      yv: 0,
      ytv: 0,
      yrv: 0,
    });
    return data;
  }

  async manipulateTracks(op, pid, trackIds) {
    const ids = `[${trackIds.join(',')}]`;
    try {
      return await this.eapi('/playlist/manipulate/tracks', { op, pid, trackIds: ids, imme: 'true' });
    } catch (e) {
      if (e.code === 512 && op === 'add') {
        const doubled = `[${trackIds.concat(trackIds).join(',')}]`;
        return this.eapi('/playlist/manipulate/tracks', { op, pid, trackIds: doubled, imme: 'true' });
      }
      throw e;
    }
  }

  async createPlaylist(name, isPrivate) {
    const data = await this.eapi('/playlist/create', { name, privacy: isPrivate ? 10 : 0, type: 'NORMAL' });
    return data.id;
  }

  async deletePlaylist(id) {
    return this.eapi('/playlist/remove', { ids: `[${id}]` });
  }

  async subscribePlaylist(id, subscribe) {
    return this.eapi(`/playlist/${subscribe ? 'subscribe' : 'unsubscribe'}`, { id });
  }

  async album(id) {
    return this.eapi(`/v1/album/${id}`);
  }

  async artist(id) {
    return this.eapi(`/v1/artist/${id}`);
  }

  async artistAlbums(id, limit = 100, offset = 0) {
    return this.eapi(`/artist/albums/${id}`, { limit, offset, total: true });
  }

  // ── search ─────────────────────────────────────────────────────────────
  async search(keywords, type = 1, limit = 30, offset = 0) {
    const data = await this.eapi('/cloudsearch/pc', { s: keywords, type, limit, offset, total: true });
    return data.result || {};
  }

  async searchSuggest(keywords) {
    const data = await this.eapi('/search/suggest/web', { s: keywords });
    return data.result || null;
  }

  async searchDefault() {
    const data = await this.eapi('/search/default');
    return (data.data && data.data.showKeyword) || '';
  }

  // ── comments ───────────────────────────────────────────────────────────
  async comments(songId, limit = 20, offset = 0) {
    return this.eapi(`/v1/resource/comments/R_SO_4_${songId}`, { limit, offset });
  }

  // ── quality fallbacks ──────────────────────────────────────────────────
  async playableUrl(id, level, fallbacks = []) {
    const levels = [level, ...fallbacks.filter((l) => l !== level)];
    for (const lv of levels) {
      try {
        const list = await this.songUrl([id], lv);
        const item = list && list[0];
        if (item && item.url) return { ...item, requestedLevel: lv };
      } catch {
        /* try the next quality */
      }
    }
    return null;
  }
}

module.exports = { Netease };
