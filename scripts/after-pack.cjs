// electron-builder afterPack hook — trim optional Chromium payloads.
//
// These four files are only needed by backends this app never initialises:
//   dxcompiler.dll        WebGPU (Dawn) HLSL -> DXIL compiler
//   vk_swiftshader*.dll   Vulkan software rasteriser used by Dawn/WebGPU
//   vulkan-1.dll          Vulkan loader, pulled in by Dawn as well
// The player renders with Chromium's normal compositor: hardware ANGLE/D3D11
// when a GPU is available, software compositing (`--disable-gpu`) otherwise —
// both verified to run without any of them.
//
// LICENSES.chromium.html is intentionally kept: Chromium's BSD notice has to
// travel with the binaries.
const fs = require('fs');
const path = require('path');

const DROP = [
  'dxcompiler.dll',
  'vk_swiftshader.dll',
  'vk_swiftshader_icd.json',
  'vulkan-1.dll',
];

module.exports = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;
  const dir = context.appOutDir;
  let saved = 0;
  for (const name of DROP) {
    const file = path.join(dir, name);
    try {
      const size = fs.statSync(file).size;
      fs.unlinkSync(file);
      saved += size;
      console.log(`  • trimmed ${name} (${(size / 1048576).toFixed(1)} MB)`);
    } catch {
      /* already gone or not shipped by this Electron build */
    }
  }
  if (saved) console.log(`  • trimmed ${(saved / 1048576).toFixed(1)} MB of unused Chromium payload`);
};
