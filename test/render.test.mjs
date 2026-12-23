import { test, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import sharp from "sharp";
import { load, level, one, withWalls } from "./helpers.mjs";
import { compare, trimmed } from "./compare.mjs";

const { decodeLevel, LevelError } = load("level/decode");
const { loadArt } = load("render/art");
const { frame } = load("render/frame");
const { planDraws } = load("render/plan");
const { render } = load("render/raster");

let art, fixture;
before(async () => {
  art = await loadArt("art");
  fixture = await decodeLevel(fs.readFileSync("test/fixtures/JAW0-2MK1.level"));
});

const blockDraws = l => planDraws(l, art).draws.filter(d => d.from === "block");

test("frames the blank level from its walls", () => {
  const f = frame(fixture, art);
  assert.deepEqual(f.bounds.map(v => Math.round(v * 10) / 10), [-54.5, -35.5, 43.5, 20.5]);
  assert.deepEqual([f.width, f.height], [2048, 1172]);
});

test("unmoved walls come from the scene", () => {
  const [x0, y0, x1, y1] = frame(level([]), art).bounds;
  assert.deepEqual([(x0 + x1) / 2, (y0 + y1) / 2, Math.round(x1 - x0)], [-0.5, -8, 72]);
});

test("draws only saved wire pieces", () => {
  const l = level([{ blockID: 55 }, { blockID: 13, mainID: "0", subElement: "BarbedwireSetPiece1" }]);
  assert.equal(blockDraws(l).length, 1);
});

test("tint is doubled", () => {
  assert.equal(blockDraws(one({ blockID: 41, color: [0.122, 0.122, 0.122] }))[0].tint[0], 0.244);
});

test("counts unknown pieces and still renders", async () => {
  const r = await render(one({ blockID: 9999 }), art);
  assert.equal(r.missing, 1);
  assert.ok(r.png.length > 0);
});

test("counts an unknown level theme", () => {
  assert.equal(planDraws(level([], { scene: "NoSuchPlace" }), art).missing, 1);
});

test("rejects absurd walls", () => assert.rejects(render(withWalls(-5000, 5000), art), LevelError));

test("rejects walls that cross over", () => assert.rejects(render(withWalls(20, -20), art), LevelError));

test("matches the reference picture", async () => {
  const r = await render(fixture, art);
  fs.mkdirSync("test/out", { recursive: true });
  fs.writeFileSync("test/out/JAW0-2MK1.png", r.png);
  const d = await compare(...await trimmed(r.png, fs.readFileSync("test/fixtures/JAW0-2MK1.png")));
  console.log("difference", d);
  assert.ok(d.mean <= 5.5, `mean ${d.mean}`);
  assert.ok(d.over40 <= 0.02, `over40 ${d.over40}`);
});

test("draws the start plank where the level moved it", () => {
  const plank = planDraws(fixture, art).draws.filter(d => d.from === "StartPlank");
  assert.ok(plank.length > 0);
  for (const d of plank) assert.ok(Math.abs(d.matrix[2] + 35.5) < 2 && Math.abs(d.matrix[5] + 5) < 2);
});

test("leaves out a scene object the level destroyed", () => {
  const goals = l => planDraws(l, art).draws.filter(d => d.from === "GoalBlock").length;
  assert.equal(goals(level([], { destroyed: ["GoalBlock"] })), 0);
  assert.ok(goals(level([])) > 0);
});

test("draws only saved glue pieces", () => {
  const l = level([{ blockID: 54 }, { blockID: 54, mainID: "0", subElement: "GluePiece_SetPiece" }]);
  assert.equal(planDraws(l, art).draws.filter(d => d.from === "block").length, 1);
});

test("the rotator takes its saved colour", () => {
  const { draws } = planDraws(one({ blockID: 69, color: [0.122, 0.122, 0.122] }), art);
  const own = draws.filter(d => d.from === "block");
  assert.ok(own.length > 0);
  for (const d of own) assert.equal(d.tint[0], 0.244);
});

test("a coin is drawn face on, at its real size", () => {
  const coin = planDraws(one({ blockID: 30 }), art).draws.find(d => d.from === "block").part;
  assert.deepEqual(coin.rect, [41, 71]);
  assert.equal(coin.ppu, 64);
});

test("the blank level has graph paper lines", async () => {
  const r = await render(level([], { background: 9 }), art);
  const { data, info } = await sharp(r.png).raw().toBuffer({ resolveWithObject: true });
  const { bounds: [x0, , , y1], scale } = frame(level([]), art);
  const at = (x, y) => data[(Math.round((y1 - y) * scale) * info.width + Math.round((x - x0) * scale)) * info.channels];
  const line = Math.max(at(3.45, 0.9), at(3.5, 0.9), at(3.55, 0.9));
  assert.ok(line > at(5.0, 0.9) + 10, `major line ${line} against ${at(5.0, 0.9)}`);
});

const middlePixel = async l => {
  const r = await render(l, art);
  const { data, info } = await sharp(r.png).raw().toBuffer({ resolveWithObject: true });
  const at = (Math.round(info.height * 0.42) * info.width + Math.round(info.width * 0.47)) * info.channels;
  return [data[at], data[at + 1], data[at + 2]];
};

test("draws the night sky background", async () => {
  const [r, g, b] = await middlePixel(level([], { background: 5 }));
  assert.ok(r < 90 && g < 90 && b < 110, `${r},${g},${b}`);
});

test("draws the blue paper background", async () => {
  const [r, g, b] = await middlePixel(level([], { background: 13 }));
  assert.ok(b > r + 60 && g > r + 40, `${r},${g},${b}`);
});

test("a blank level with no background gets the blue sky", () => {
  const sky = planDraws(level([]), art).draws.filter(d => d.from === "background");
  assert.deepEqual(sky, planDraws(level([], { background: 1 }), art).draws.filter(d => d.from === "background"));
  assert.ok(sky.length > 0);
});

test("the background's light tints the pieces", () => {
  const red = background => blockDraws(level([{ blockID: 1 }], { background }))[0].tint[0];
  assert.ok(Math.abs(red(5) / red(8) - 0.8) < 0.01, `${red(5)} against ${red(8)}`);
});

test("themed levels draw their own scenery and no custom background", () => {
  const { draws } = planDraws(level([], { scene: "Volcano", background: 5 }), art);
  assert.ok(draws.filter(d => d.from === "scenery").length > 20);
  assert.equal(draws.filter(d => d.from === "background").length, 0);
});

test("every background in the game is exported", () => {
  assert.deepEqual(Object.keys(art.manifest.backgrounds).map(Number).sort((a, b) => a - b),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
});

test("the blank level darkens to black along the bottom", async () => {
  const r = await render(level([], { background: 9 }), art);
  const { data, info } = await sharp(r.png).raw().toBuffer({ resolveWithObject: true });
  const at = row => data[(row * info.width + Math.round(info.width / 3)) * info.channels];
  assert.ok(at(info.height - 1) < 40 && at(info.height - 60) > 150, `${at(info.height - 1)} ${at(info.height - 60)}`);
});

test("a moved level goal is drawn only where it was moved to", async () => {
  const l = await decodeLevel(fs.readFileSync("test/fixtures/F0TK-A1FW.level"));
  const goals = planDraws(l, art).draws.filter(d => d.part.path === "GoalBlock/Sprite");
  assert.deepEqual(goals.map(d => [d.matrix[2], d.matrix[5]].map(Math.round)), [[19, 3]]);
});
