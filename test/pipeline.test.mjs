import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "./helpers.mjs";

const { createPipeline, createCooldown, replyText, Busy, BadCode } = load("pipeline");
const { NotFound, Unreachable } = load("backend");
const { CdnError } = load("cdn");
const { LevelError } = load("level/decode");

const tick = () => new Promise(done => setImmediate(done));

function parts(over = {}) {
  const calls = { backend: [], draw: 0, upload: [] };
  const stored = new Map();
  const deps = {
    version: "1",
    library: { find: async () => null },
    backend: { getLevel: async code => { calls.backend.push(code); return { name: "Jungle", file: Buffer.from(code), created: null }; } },
    draw: async () => { calls.draw++; return { png: Buffer.from("PNG"), missing: 0, modifiers: ["Jetpacks!"] }; },
    upload: async level => { calls.upload.push(level); return `https://cdn.example.test/l/${level.code}`; },
    cache: { get: (code, v) => stored.get(code + v) ?? null, set: (code, v, entry) => stored.set(code + v, entry) },
    ...over,
  };
  return { calls, pipeline: createPipeline(deps) };
}

test("accepts codes however they're typed", async () => {
  const { pipeline, calls } = parts();
  for (const typed of ["jaw0-2mk1", "JAW02MK1", " JAW0 2MK1 "]) assert.equal((await pipeline.map(typed)).code, "JAW0-2MK1");
  assert.deepEqual(calls.backend, ["JAW02MK1"]);
  for (const typed of ["abc", "", "@everyone", "JAW0-2MK1X", "JAW0_2MK1"]) await assert.rejects(pipeline.map(typed), BadCode);
});

test("uploads what was drawn and serves the same code from memory afterwards", async () => {
  const { pipeline, calls } = parts();
  const first = await pipeline.map("ABCD-1234");
  assert.deepEqual(first, { url: "https://cdn.example.test/l/ABCD-1234", name: "Jungle", code: "ABCD-1234", missing: 0 });
  assert.deepEqual(calls.upload[0], { png: Buffer.from("PNG"), name: "Jungle", code: "ABCD-1234", modifiers: ["Jetpacks!"], created: null });
  assert.deepEqual(await pipeline.map("abcd1234"), first);
  assert.deepEqual([calls.backend.length, calls.draw, calls.upload.length], [1, 1, 1]);
});

test("the same code asked for twice at once is drawn once", async () => {
  const { pipeline, calls } = parts();
  const [a, b] = await Promise.all([pipeline.map("ABCD-1234"), pipeline.map("ABCD-1234")]);
  assert.deepEqual(a, b);
  assert.deepEqual([calls.backend.length, calls.draw, calls.upload.length], [1, 1, 1]);
});

const code = i => `AAAA-${String(i).padStart(4, "0")}`;

test("draws one map at a time, holds twenty more and turns the next away", async () => {
  let running = 0, most = 0, open;
  const gate = new Promise(done => { open = done; });
  const { pipeline } = parts({ draw: async () => {
    most = Math.max(most, ++running);
    await gate;
    running--;
    return { png: Buffer.from("PNG"), missing: 0, modifiers: [] };
  } });
  const jobs = [];
  for (let i = 0; i <= 20; i++) jobs.push(pipeline.map(code(i)));
  await tick();
  await assert.rejects(pipeline.map(code(21)), Busy);
  open();
  await Promise.all(jobs);
  assert.equal(most, 1);
  await pipeline.map(code(21));
});

test("a failed map leaves the queue working and can be retried", async () => {
  let fail = true;
  const { pipeline } = parts({ upload: async () => { if (fail) { fail = false; throw new CdnError("no"); } return "https://x.test/l/1"; } });
  await assert.rejects(pipeline.map("ABCD-1234"), CdnError);
  assert.equal((await pipeline.map("ABCD-1234")).url, "https://x.test/l/1");
});

test("replies with the link, and says so when pieces are missing", () => {
  const result = { url: "https://cdn.example.test/l/x", name: "Jungle", code: "ABCD-1234", missing: 0 };
  assert.equal(replyText(result), "**Jungle** (ABCD-1234)\nhttps://cdn.example.test/l/x");
  assert.equal(replyText({ ...result, missing: 3 }),
    "**Jungle** (ABCD-1234)\nhttps://cdn.example.test/l/x\n3 pieces couldn't be drawn, so this picture is incomplete.");
});

test("a level name can't ping, format or plant a link", () => {
  const shown = name => replyText({ url: "u", name, code: "ABCD-1234", missing: 0 }).split("\n")[0];
  assert.equal(shown("@everyone **hi** [x](https://bad.test)"),
    "**@​everyone \\*\\*hi\\*\\* \\[x\\]\\(https:​//bad.test\\)** (ABCD-1234)");
  assert.equal(shown("a\nb\u0000c"), "**a b c** (ABCD-1234)");
  assert.equal(shown("   "), "**Unnamed** (ABCD-1234)");
  assert.equal(shown("😀 niveau é"), "**😀 niveau é** (ABCD-1234)");
});

test("each failure has its own plain reply", () => {
  const cases = [
    [new BadCode(), "That isn't a level code. It looks like ABCD-1234."],
    [new NotFound(), "No level found with that code."],
    [new Unreachable(), "Couldn't reach the game's servers. Try again in a bit."],
    [new CdnError(), "Drew the map, but couldn't upload it. Try again in a bit."],
    [new LevelError(), "That level can't be drawn."],
    [new Busy(), "I'm busy drawing other maps. Try again in a minute."],
    [new TypeError("secret detail"), "Something went wrong. Try again in a bit."],
  ];
  for (const [error, text] of cases) assert.equal(replyText(error), text);
});

test("one request per person every ten seconds", () => {
  let now = 0;
  const allowed = createCooldown(10_000, () => now);
  assert.equal(allowed("a"), true);
  assert.equal(allowed("a"), false);
  assert.equal(allowed("b"), true);
  now = 10_000;
  assert.equal(allowed("a"), true);
});

test("invisible and text-direction characters never reach the reply", () => {
  const shown = name => replyText({ url: "u", name, code: "ABCD-1234", missing: 0 }).split("\n")[0];
  assert.equal(shown("‮abc⁦"), "**abc** (ABCD-1234)");
  assert.equal(shown("​‏"), "**Unnamed** (ABCD-1234)");
});

test("a level that already has a picture is not drawn or uploaded", async () => {
  const { pipeline, calls } = parts({ library: { find: async code => (code === "ABCD-1234" ? { url: "https://cdn.example.test/l/old", name: "Old" } : null) } });
  assert.deepEqual(await pipeline.map("abcd1234"), { url: "https://cdn.example.test/l/old", name: "Old", code: "ABCD-1234", missing: 0 });
  assert.deepEqual([calls.backend.length, calls.draw, calls.upload.length], [0, 0, 0]);
  await pipeline.map("WXYZ-9999");
  assert.equal(calls.draw, 1);
});
