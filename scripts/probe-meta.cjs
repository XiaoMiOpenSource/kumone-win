const m = require("E:/DeepSeekHarness/kumone-win/app/electron/unblock-meta.cjs");
(async () => {
  for (const [name, artist, dur] of [["漠河舞厅", "柳爽", 334000], ["罗刹海市", "刀郎", 288000], ["夜航星", "不才", 305000]]) {
    const t0 = Date.now();
    const r = await m.meta({ id: 1, name, artists: [{ name: artist }], duration: dur });
    console.log(name.padEnd(8), Date.now() - t0, "ms | pic:", r && r.pic ? "Y" : "N", "| lrc:", r && r.lyric ? r.lyric.length : 0, "| src:", (r && r.source) || "-", "| picUrl:", r && r.pic ? r.pic.slice(0, 60) : "-");
  }
})();
