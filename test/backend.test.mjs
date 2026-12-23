import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { load } from "./helpers.mjs";

const { createBackend, NotFound, Unreachable } = load("backend");
const reply = name => JSON.parse(fs.readFileSync(`test/fixtures/reply-${name}.json`, "utf8"));
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), "mapbot-"));
const cfg = dataDir => ({ url: "https://example.test/dispatcherv2", appId: "12345", secret: "s3cret-value", appVersion: "1.0.0", dataDir });

const ok = data => ({ responses: [{ status: 200, data }] });
const signedIn = () => ok({ sessionId: "sess", userId: "user-1" });
const levelReply = () => ok({ response: { scriptData: { url: "https://files.test/x/uploadedLevels/a b/c.z", name: "My <Level>" } } });

/** A game server that answers script calls from `script`, then always with a level. */
function server(script = []) {
  const calls = [], downloads = [];
  const fetch = async (url, init) => {
    if (!init?.method) {
      downloads.push(String(url));
      return new Response(Buffer.from("LEVELDATA"));
    }
    const body = JSON.parse(init.body);
    calls.push({ ...body.messages[0], sessionId: body.sessionId, packetId: body.packetId, headers: init.headers, raw: init.body });
    const answer = body.messages[0].service === "authenticationV2" ? signedIn() : script.shift() ?? levelReply();
    return new Response(JSON.stringify(answer));
  };
  return { fetch, calls, downloads, signIns: () => calls.filter(c => c.operation === "AUTHENTICATE") };
}

test("fetches a level, signing in once and never counting a download", async () => {
  const s = server();
  const backend = createBackend(cfg(dir()), s.fetch);
  const level = await backend.getLevel("ABCD1234");
  await backend.getLevel("ABCD1234");
  assert.equal(level.name, "My <Level>");
  assert.equal(level.file.toString(), "LEVELDATA");
  assert.equal(level.created, null);
  assert.equal(s.signIns().length, 1);
  const script = s.calls[1];
  assert.equal(script.data.scriptData.incrementGetCount, 0);
  assert.equal(script.data.scriptData.code, "ABCD1234");
  assert.equal(script.sessionId, "sess");
  assert.equal(script.headers["X-APPID"], "12345");
  assert.equal(script.headers["X-SIG"], crypto.createHash("md5").update(script.raw + "s3cret-value").digest("hex").toUpperCase());
  assert.deepEqual(s.calls.map(c => c.packetId), [0, 1, 2]);
  assert.equal(s.downloads[0], "https://files.test/x/uploadedLevels/a%20b%2Fc.z");
});

test("keeps its anonymous identity across restarts", async () => {
  const d = dir(), first = server(), second = server();
  await createBackend(cfg(d), first.fetch).getLevel("ABCD1234");
  await createBackend(cfg(d), second.fetch).getLevel("ABCD1234");
  const a = first.signIns()[0].data, b = second.signIns()[0].data;
  assert.equal(b.anonymousId, a.anonymousId);
  assert.equal(b.profileId, "user-1");
});

test("signs in again when the session has expired", async () => {
  const s = server([levelReply(), reply("expired")]);
  const backend = createBackend(cfg(dir()), s.fetch);
  await backend.getLevel("ABCD1234");
  assert.equal((await backend.getLevel("ABCD1234")).name, "My <Level>");
  assert.equal(s.signIns().length, 2);
});

test("an unknown code is NotFound", async () => {
  const backend = createBackend(cfg(dir()), server([reply("not-found")]).fetch);
  await assert.rejects(backend.getLevel("ZZZZZZZZ"), NotFound);
});

test("a failing network, server or download is Unreachable and never shows the secret", async () => {
  const broken = [
    async () => { throw new Error("connect failed s3cret-value"); },
    async () => new Response("<html>busy</html>", { status: 502 }),
    async (url, init) => init?.method ? server().fetch(url, init) : new Response("no", { status: 404 }),
    async (url, init) => init?.method ? server().fetch(url, init) : new Response(Buffer.alloc(2_000_001)),
    server([ok({ response: { scriptData: { url: "http://files.test/uploadedLevels/a" } } })]).fetch,
  ];
  for (const fetch of broken) {
    const error = await createBackend(cfg(dir()), fetch).getLevel("ABCD1234").catch(e => e);
    assert.ok(error instanceof Unreachable, String(error));
    assert.ok(!error.message.includes("s3cret-value"), error.message);
  }
});
