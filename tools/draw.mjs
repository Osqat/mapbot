// node tools/draw.mjs <file.level> <out.png>   (run from mapbot/, after npm run build)
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const [input, output] = process.argv.slice(2);
if (!input || !output) {
  console.error("Usage: node tools/draw.mjs <file.level> <out.png>");
  process.exit(1);
}
const art = await require("../dist/render/art.js").loadArt(new URL("../art", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const level = await require("../dist/level/decode.js").decodeLevel(fs.readFileSync(input));
const r = await require("../dist/render/raster.js").render(level, art);
fs.writeFileSync(output, r.png);
console.log(`${level.scene} (background ${level.background}): ${r.width}x${r.height}, ${level.blocks.length} pieces, ${r.missing} not drawn`);
