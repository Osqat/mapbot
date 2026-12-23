import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { load } from "./helpers.mjs";

const { openCache } = load("cache");
const file = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), "mapbot-")), "data", "cache.json");
const entry = { url: "https://cdn.example.test/l/x", name: "Jungle run", missing: 0 };

test("remembers a link across restarts, only for the same drawing version", () => {
  const f = file();
  openCache(f).set("ABCD-1234", "1+1.0.0", entry);
  assert.deepEqual(openCache(f).get("ABCD-1234", "1+1.0.0"), entry);
  assert.equal(openCache(f).get("ABCD-1234", "2+1.0.0"), null);
  assert.equal(openCache(f).get("WXYZ-9999", "1+1.0.0"), null);
});

test("starts empty from a corrupt file and can write over it", () => {
  const f = file();
  fs.mkdirSync(path.dirname(f), { recursive: true });
  for (const junk of ["{half", "null", "[1]"]) {
    fs.writeFileSync(f, junk);
    const cache = openCache(f);
    assert.equal(cache.get("ABCD-1234", "1"), null);
    cache.set("ABCD-1234", "1", entry);
    assert.deepEqual(openCache(f).get("ABCD-1234", "1"), entry);
  }
});
