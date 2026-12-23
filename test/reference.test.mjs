// Every test/fixtures/<CODE>.level with a matching <CODE>.png (the game's imgur picture) must draw like it.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { load } from "./helpers.mjs";
import { compare, trimmed } from "./compare.mjs";

const { decodeLevel } = load("level/decode");
const { loadArt } = load("render/art");
const { render } = load("render/raster");

const art = await loadArt("art");
const codes = fs.readdirSync("test/fixtures").filter(f => f.endsWith(".level")).map(f => f.slice(0, -6));

for (const code of codes) {
  test(`${code} matches the game's picture`, async () => {
    const r = await render(await decodeLevel(fs.readFileSync(`test/fixtures/${code}.level`)), art);
    assert.equal(r.missing, 0, "pieces that couldn't be drawn");
    const d = await compare(...await trimmed(r.png, fs.readFileSync(`test/fixtures/${code}.png`)));
    // The volcano's lava geysers and fall are mid-animation in the game's picture, at a different moment each time.
    assert.ok(d.mean <= (code === "38GC-536D" ? 14 : 7.5), `mean ${d.mean}`);
    assert.ok(d.over40 <= (code === "38GC-536D" ? 0.15 : 0.035), `over40 ${d.over40}`);
  });
}
