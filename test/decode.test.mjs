import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";

const { decodeLevel, LevelError } = createRequire(import.meta.url)("../dist/level/decode.js");
const file = fs.readFileSync("test/fixtures/JAW0-2MK1.level");

test("decodes the fixture", async () => {
  const l = await decodeLevel(file);
  assert.equal(l.scene, "BlankLevel");
  assert.equal(l.background, 9);
  assert.equal(l.blocks.length, 988);
  assert.equal(l.blocks.filter(b => b.blockID === 13).length, 267);
  assert.equal(l.mods.PlatformSpeedMode, "4");
  assert.equal(l.moved.find(m => m.path === "LeftWall").x, -59);
  assert.deepEqual(l.destroyed, ["GoalBlock"]);
});

test("rejects junk", () => assert.rejects(decodeLevel(Buffer.from("not a level")), LevelError));

test("rejects oversized input", () => assert.rejects(decodeLevel(Buffer.alloc(3_000_000)), LevelError));

test("rejects a huge declared size", () => {
  const h = Buffer.from(file);
  h.writeBigUInt64LE(500_000_000n, 5);
  return assert.rejects(decodeLevel(h), LevelError);
});
