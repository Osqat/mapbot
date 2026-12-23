// node tools/catalogue.mjs <folder>   draws every theme, background and piece, to check them by eye.
import fs from "node:fs";
import sharp from "sharp";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const out = process.argv[2];
const art = await require("../dist/render/art.js").loadArt("art");
const { render } = require("../dist/render/raster.js");
const empty = { background: null, moved: [], destroyed: [], mods: {}, blocks: [] };

async function sheet(name, items, columns, cell) {
  const [w, h] = cell;
  const tiles = [];
  for (const [i, [label, level]] of items.entries()) {
    const r = await render(level, art);
    const text = Buffer.from(`<svg width="${w}" height="20"><rect width="${w}" height="20" fill="black"/><text x="4" y="15" font-size="13" fill="white">${label}${r.missing ? "  MISSING" : ""}</text></svg>`);
    const picture = await sharp(r.png).resize(w, h - 20, { fit: "contain", background: "#ff00ff" }).toBuffer();
    const at = { left: (i % columns) * w, top: Math.floor(i / columns) * h };
    tiles.push({ input: text, ...at }, { input: picture, left: at.left, top: at.top + 20 });
  }
  const rows = Math.ceil(items.length / columns);
  await sharp({ create: { width: w * columns, height: h * rows, channels: 3, background: "#ff00ff" } })
    .composite(tiles).png().toFile(`${out}/${name}.png`);
}

const themes = Object.keys(art.manifest.scenes).filter(s => s !== "BlankLevel").sort();
await sheet("themes", themes.map(scene => [scene, { ...empty, scene }]), 4, [480, 320]);
const backgrounds = Object.entries(art.manifest.backgrounds);
await sheet("backgrounds", backgrounds.map(([id, b]) => [`${id} ${b.name}`, { ...empty, scene: "BlankLevel", background: Number(id) }]), 4, [480, 270]);

// A piece, plus the entries a level saves for the barbs, ice and glue on it.
function withAttached(blockID, at, sceneID) {
  const block = { sceneID, blockID, x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, color: null, damage: 0, ...at };
  const names = new Set(art.manifest.pieces[blockID].parts.map(p => p.piece).filter(p => /Piece(\d+|_SetPiece)?$/.test(p ?? "")));
  return [block, ...[...names].map((subElement, i) => ({ ...block, sceneID: `${sceneID}.${i}`, mainID: sceneID, subElement }))];
}

// Each piece alone in a small walled blank level.
const wall = (path, x, y) => ({ path, x, y, rz: 0, sx: 1, sy: 1 });
const moved = [wall("LeftWall", -8.5, 0), wall("RightWall", 8.5, 0), wall("Ceiling", 0, 8.5), wall("DeathPit", 0, -8.5),
  wall("StartPlank", -30, 0)];
const pieces = Object.entries(art.manifest.pieces).map(([id, p]) => [`${id} ${p.name}`, {
  ...empty, scene: "BlankLevel", background: 9, moved, destroyed: ["GoalBlock"],
  blocks: withAttached(Number(id), {}, "0"),
}]);
for (let i = 0; i < pieces.length; i += 36) await sheet(`pieces${i / 36 + 1}`, pieces.slice(i, i + 36), 6, [240, 250]);

// Turned, mirrored and stacked pieces.
const id = name => Number(Object.keys(art.manifest.pieces).find(k => art.manifest.pieces[k].name === name));
const small = blocks => ({ ...empty, scene: "BlankLevel", background: 9, moved, destroyed: ["GoalBlock"], blocks });
const turns = [["", {}], [" 90", { rz: 90 }], [" 180", { rz: 180 }], [" 270", { rz: 270 }], [" mirrored", { ry: 180 }], [" upside down", { rx: 180 }]];
const turned = ["10_Stairs", "09_L Boards", "86_ArrowShooter", "207_PaperAirplaneShooter", "HockeyShooter", "87_Tennis Ball Shooter"]
  .flatMap(name => turns.map(([label, at]) => [name + label, small(withAttached(id(name), at, "0"))]));
await sheet("turned", turned, 6, [240, 250]);
const stack = (...list) => small(list.flatMap(([name, at], i) => withAttached(id(name), at, String(i))));
await sheet("stacked", [
  ["box, barbs on top", stack(["01_1x1 Box", {}], ["21_PiecedBarbedWirex1", { y: 1 }])],
  ["set piece, barbs on top", stack(["108_SetPiece4x4", {}], ["23_PiecedBarbedWirex3_Setpiece", { y: 2.5 }])],
  ["plank, ice on top", stack(["04_Plank4", {}], ["PiecedIcex3", { y: 0.5 }])],
  ["plank, glue underneath", stack(["04_Plank4", {}], ["Glue", { y: -0.5, rz: 180 }])],
  ["box over set piece", stack(["108_SetPiece4x4", {}], ["01_1x1 Box", {}])],
  ["set piece over box", stack(["01_1x1 Box", {}], ["108_SetPiece4x4", {}])],
  ["crossbow on a block", stack(["107_SetPiece2x2", {}], ["86_ArrowShooter", { x: 0.5, y: 1.5 }])],
  ["spikes on a mover", stack(["96_HorizontalMove", {}], ["11_1x1 Spike Block", { y: 1 }])],
], 4, [360, 360]);
