import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { load } from "./helpers.mjs";

const { createDrawer } = load("drawer");
const { LevelError } = load("level/decode");
const drawer = createDrawer("art");
after(() => drawer.close());

test("draws a level off the main thread, and survives a file it can't read", async () => {
  await assert.rejects(drawer.draw(Buffer.from("not a level at all")), LevelError);
  let beats = 0;
  const heart = setInterval(() => beats++, 20);
  const drawn = await drawer.draw(fs.readFileSync("test/fixtures/JAW0-2MK1.level"));
  clearInterval(heart);
  assert.equal(drawn.missing, 0);
  assert.equal(drawn.png.subarray(1, 4).toString(), "PNG");
  assert.ok(Array.isArray(drawn.modifiers));
  assert.ok(beats >= 10, `main thread only beat ${beats} times`);
});

test("a drawing that takes too long is given up on, and the next one still works", async () => {
  const hasty = createDrawer("art", 1);
  await assert.rejects(hasty.draw(fs.readFileSync("test/fixtures/JAW0-2MK1.level")), LevelError);
  hasty.close();
  assert.equal((await drawer.draw(fs.readFileSync("test/fixtures/H86B-RDEP.level"))).missing, 0);
});
