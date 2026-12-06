/**
 * Cover + lyric lookup for grey (unavailable on NetEase) tracks.
 *
 * Same contract as kumone's AudioSourceProvider matcher: a candidate only
 * counts when title, lead artist, version markers and duration (±5 s) all
 * agree. Kept in its own module so the audio path stays a single round trip.
 */
const { get, matches, keyword } = require('./unblock.cjs');

/** Lyrics and art only need to belong to the same recording, so this is
 *  deliberately looser than the audio matcher: same title, same lead artist,
 *  and duration within 30 s (live/remastered copies vary). */
function looseMatch(track, { title, artist, durationMS }) {
  const norm = (value) =>
    String(value || '')
      .normalize('NFKD')
      .toLowerCase()
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\p{L}\p{N}]/gu, '');
  const want = norm(track?.name);
  if (!want || norm(title) !== want) return false;
  const lead = norm(track?.artists?.[0]?.name);
  if (lead) {
    const names = String(artist || '')
      .split(/[\/&、,，;；]/)
      .map(norm)
      .filter(Boolean);
    if (names.length && !names.includes(lead)) return false;
  }
  const wantMs = Number(track?.duration) || 0;
  const gotMs = Number(durationMS) || 0;
  if (wantMs && gotMs && Math.abs(gotMs - wantMs) > 30000) return false;
  return true;
}

function lrcFromList(list) {
  const out = [];
  for (const row of list || []) {
    const t = Number(row?.time);
    if (!Number.isFinite(t)) continue;
    const text = String(row?.lineLyric ?? '').trim();
    if (!text) continue;
    const mm = String(Math.floor(t / 60)).padStart(2, '0');
    const ss = (t % 60).toFixed(2).padStart(5, '0');
    out.push(`[${mm}:${ss}]${text}`);
  }
  return out.length ? out.join('\n') : null;
}

function cleanup(text) {
  return text
    .replace(/^\uFEFF/, '')
    .replace(/\r/g, '')
    .split('\n')
    .filter((line) => !/^\[[^\]]*\](酷狗|QQ音乐|网易云|酷我)/.test(line.trim()))
    .join('\n');
}

async function kuwoMeta(track) {
  const q = encodeURIComponent(keyword(track));
  const searchURL =
    `https://search.kuwo.cn/r.s?&correct=1&vipver=1&stype=comprehensive&encoding=utf8` +
    `&rformat=json&mobi=1&show_copyright_off=1&searchapi=6&all=${q}`;
  let songs = [];
  try {
    const json = JSON.parse(await get(searchURL, { timeout: 2000 }));
    songs = json?.content?.[1]?.musicpage?.abslist || [];
  } catch {
    return null;
  }
  let rid = '';
  for (const item of songs.slice(0, 5)) {
    const candidate = String(item?.MUSICRID || '').split('_').pop();
    if (!candidate) continue;
    if (
      looseMatch(track, {
        title: item?.SONGNAME,
        artist: item?.ARTIST,
        durationMS: (Number(item?.DURATION) || 0) * 1000,
      })
    ) {
      rid = candidate;
      break;
    }
  }
  if (!rid) return null;
  // this endpoint answers 301 roughly every other call unless a fresh csrf
  // token accompanies the request, so retry a couple of times
  for (let attempt = 0; attempt < 3; attempt++) {
    const token = `KW${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
    try {
      const raw = await get(`https://m.kuwo.cn/newh5/singles/songinfoandlrc?musicId=${rid}`, {
        headers: { Referer: 'https://m.kuwo.cn/', Cookie: `kw_token=${token}`, csrf: token },
        timeout: 3000,
      });
      const json = JSON.parse(raw);
      const info = json?.data?.songinfo || {};
      const lyric = lrcFromList(json?.data?.lrclist);
      const pic = info.albumpic || info.pic || info.pic_hq || null;
      if (lyric || pic) {
        return {
          source: 'kuwo',
          pic: pic ? String(pic).replace(/^http:/, 'https:') : null,
          lyric,
        };
      }
    } catch {
      /* retry with a fresh token */
    }
    await new Promise((resolve) => setTimeout(resolve, 180));
  }
  return null;
}

async function kugouMeta(track) {
  const q = encodeURIComponent(keyword(track));
  let list = [];
  try {
    const json = JSON.parse(
      await get(
        `https://songsearch.kugou.com/song_search_v2?keyword=${q}&page=1&pagesize=5` +
          `&platform=WebFilter&userid=0&clientver=2000&iscorrection=1&privilege_filter=0`,
        { timeout: 3000 }
      )
    );
    list = json?.data?.lists || [];
  } catch {
    return null;
  }
  let hit = null;
  for (const item of list.slice(0, 5)) {
    if (
      looseMatch(track, {
        title: item?.SongName,
        artist: item?.SingerName,
        durationMS: (Number(item?.Duration) || 0) * 1000,
      })
    ) {
      hit = item;
      break;
    }
  }
  if (!hit) return null;
  const rawPic = hit.Image || hit.AlbumImage || '';
  const pic = rawPic ? String(rawPic).replace(/^http:/, 'https:').replace('{size}', '400') : null;
  let lyric = null;
  try {
    const found = JSON.parse(
      await get(
        `https://krcs.kugou.com/search?ver=1&man=yes&client=mobi&keyword=${q}` +
          `&duration=${(Number(hit.Duration) || 0) * 1000}&hash=${hit.FileHash || ''}`,
        { timeout: 3000 }
      )
    );
    const cand = (found?.candidates || [])[0];
    if (cand && cand.id) {
      const dl = JSON.parse(
        await get(
          `https://lyrics.kugou.com/download?ver=1&client=pc&id=${cand.id}` +
            `&accesskey=${cand.accesskey}&fmt=lrc&charset=utf8`,
          { timeout: 3000 }
        )
      );
      const text = Buffer.from(dl?.content || '', 'base64').toString('utf8');
      if (text && /\[\d{2}:\d{2}/.test(text)) {
        lyric = cleanup(text);
      }
    }
  } catch {
    /* a cover alone still helps */
  }
  if (!lyric && !pic) return null;
  return { source: 'kugou', pic, lyric };
}

async function qqMeta(track) {
  const q = encodeURIComponent(keyword(track));
  const searchURL =
    `https://c.y.qq.com/soso/fcgi-bin/client_search_cp?p=1&n=8&w=${q}` + `&format=json&new_json=1&cr=1`;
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
      looseMatch(track, {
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
  const albumMid = hit?.album?.mid || hit?.albummid || '';
  const pic = albumMid ? `https://y.gtimg.cn/music/photo_new/T002R300x300M000${albumMid}.jpg` : null;
  let lyric = null;
  try {
    const raw = await get(
      `https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg?songmid=${mid}&format=json&nobase64=1&g_tk=5381`,
      { headers: { Referer: 'https://y.qq.com/portal/player.html' }, timeout: 2000 }
    );
    const parsed = JSON.parse(raw.replace(/^[^{[]*/, ''));
    const text = parsed?.lyric || '';
    if (text && text.trim()) {
      lyric = String(text).replace(/&apos;/g, "'").replace(/&quot;/g, '"');
    }
  } catch {
    /* a cover alone still helps */
  }
  if (!lyric && !pic) return null;
  return { source: 'qq', pic, lyric };
}

/** Cover + lyrics for a track that is not available on NetEase.
 *  A source may own the cover but not the lyric, so keep looking for lyrics
 *  and only fall back to a cover-only result at the end. */
async function meta(track) {
  if (!track || !track.name) return null;
  let coverOnly = null;
  for (const provider of [kugouMeta, qqMeta, kuwoMeta]) {
    try {
      const found = await provider(track);
      if (!found) continue;
      if (found.lyric) return found;
      if (!coverOnly && found.pic) coverOnly = found;
    } catch {
      /* keep trying the next source */
    }
  }
  return coverOnly;
}

/* ── direct lookup by the id the audio source gave us ────── */

async function kuwoMetaById(rid) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const token = `KW${Math.random().toString(36).slice(2, 10).toUpperCase()}`;
    try {
      const raw = await get(`https://m.kuwo.cn/newh5/singles/songinfoandlrc?musicId=${rid}`, {
        headers: { Referer: 'https://m.kuwo.cn/', Cookie: `kw_token=${token}`, csrf: token },
        timeout: 3000,
      });
      const json = JSON.parse(raw);
      const info = json?.data?.songinfo || {};
      const lyric = lrcFromList(json?.data?.lrclist);
      const pic = info.albumpic || info.pic || info.pic_hq || null;
      if (lyric || pic) {
        return { source: 'kuwo', pic: pic ? String(pic).replace(/^http:/, 'https:') : null, lyric };
      }
    } catch {
      /* retry with a fresh token */
    }
    await new Promise((resolve) => setTimeout(resolve, 160));
  }
  return null;
}

async function kugouMetaByHash(track, hash) {
  const q = encodeURIComponent(keyword(track));
  try {
    const found = JSON.parse(
      await get(
        `https://krcs.kugou.com/search?ver=1&man=yes&client=mobi&keyword=${q}` +
          `&duration=${Number(track?.duration) || 0}&hash=${hash}`,
        { timeout: 3000 }
      )
    );
    const cand = (found?.candidates || [])[0];
    if (!cand || !cand.id) return null;
    const dl = JSON.parse(
      await get(
        `https://lyrics.kugou.com/download?ver=1&client=pc&id=${cand.id}` +
          `&accesskey=${cand.accesskey}&fmt=lrc&charset=utf8`,
        { timeout: 3000 }
      )
    );
    const text = Buffer.from(dl?.content || '', 'base64').toString('utf8');
    if (!text || !/\[\d{2}:\d{2}/.test(text)) return null;
    return { source: 'kugou', pic: null, lyric: cleanup(text) };
  } catch {
    return null;
  }
}

async function qqMetaByMid(mid, albumMid) {
  const pic = albumMid
    ? `https://y.gtimg.cn/music/photo_new/T002R300x300M000${albumMid}.jpg`
    : null;
  let lyric = null;
  try {
    const raw = await get(
      `https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg?songmid=${mid}&format=json&nobase64=1&g_tk=5381`,
      { headers: { Referer: 'https://y.qq.com/portal/player.html' }, timeout: 3000 }
    );
    const parsed = JSON.parse(raw.replace(/^[^{[]*/, ''));
    const text = parsed?.lyric || '';
    if (text && /\[\d{2}:\d{2}/.test(text)) {
      lyric = text.replace(/&apos;/g, "'").replace(/&quot;/g, '"');
    }
  } catch {
    /* cover alone still helps */
  }
  if (!lyric && !pic) return null;
  return { source: 'qq', pic, lyric };
}

/** Metadata straight from the id of the source that supplied the audio. */
async function byRef(track, ref) {
  if (!ref || !ref.source) return null;
  try {
    if (ref.source === 'kuwo' && ref.rid) {
      const found = await kuwoMetaById(ref.rid);
      if (found) return found;
    } else if (ref.source === 'kugou' && ref.hash) {
      const found = await kugouMetaByHash(track, ref.hash);
      if (found) return found;
    } else if (ref.source === 'qq' && ref.mid) {
      const found = await qqMetaByMid(ref.mid, ref.albumMid);
      if (found) return found;
    }
  } catch {
    /* fall back to keyword matching below */
  }
  return meta(track);
}

module.exports = { meta, byRef, qqMeta, kuwoMeta, kugouMeta };
