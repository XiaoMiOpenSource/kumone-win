const fs = require('fs');
const p = 'electron/unblock.cjs';
let c = fs.readFileSync(p, 'utf8');
const subs = [
  ["json = JSON.parse(await get(searchURL));", "json = JSON.parse(await get(searchURL, { timeout: 2000 }));"],
  ["text = await get(convertURL, { ua: 'okhttp/3.10.0' });", "text = await get(convertURL, { ua: 'okhttp/3.10.0', timeout: 2000 });"],
  ["json = JSON.parse(await get(searchURL, { headers: { Referer: 'https://y.qq.com/' } }));", "json = JSON.parse(await get(searchURL, { headers: { Referer: 'https://y.qq.com/' }, timeout: 2000 }));"],
  ["json = JSON.parse(await get(streamURL));", "json = JSON.parse(await get(streamURL, { timeout: 2000 }));"],
  ["await get(`https://m.kugou.com/app/i/getSongInfo.php?cmd=playInfo&hash=${hit.hash}`, {\n          ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X)',\n          headers: { Referer: 'https://m.kugou.com/' },\n        })", "await get(`https://m.kugou.com/app/i/getSongInfo.php?cmd=playInfo&hash=${hit.hash}`, {\n          ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X)',\n          headers: { Referer: 'https://m.kugou.com/' },\n          timeout: 2000,\n        })"],
  ["await post('https://u.y.qq.com/cgi-bin/musicu.fcg', JSON.stringify(body), {\n        headers: { Referer: 'https://y.qq.com/' },\n      })", "await post('https://u.y.qq.com/cgi-bin/musicu.fcg', JSON.stringify(body), {\n        headers: { Referer: 'https://y.qq.com/' },\n        timeout: 2000,\n      })"],
];
let n = 0;
for (const [a, b] of subs) {
  if (c.includes(a)) {
    c = c.split(a).join(b);
    n += 1;
  } else {
    console.log('MISS:', a.slice(0, 60));
  }
}
fs.writeFileSync(p, c);
console.log(`${n}/${subs.length} applied`);
