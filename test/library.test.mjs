import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "./helpers.mjs";

const { createCdnLibrary } = load("library");

test("finds the picture the CDN already has, using the bot's key", async () => {
  let asked, auth;
  const cdn = createCdnLibrary({ baseUrl: "https://cdn.test/", key: "k" }, async (url, init) => {
    asked = url; auth = init.headers.authorization;
    return Response.json({ url: "https://cdn.test/l/abc", name: "Mine" });
  });
  assert.deepEqual(await cdn.find("ABCD-1234"), { url: "https://cdn.test/l/abc", name: "Mine" });
  assert.deepEqual([asked, auth], ["https://cdn.test/level?code=ABCD-1234", "Bearer k"]);
});

test("ignores CDN answers it can't use", async () => {
  const answering = response => createCdnLibrary({ baseUrl: "https://cdn.test", key: "k" }, async () => response);
  for (const response of [Response.json({ error: "Not found" }, { status: 404 }), new Response("<html>"),
    Response.json({ url: "https://elsewhere.test/l/abc" }), Response.json({ url: 5 }), Response.json(null)]) {
    assert.equal(await answering(response).find("ABCD-1234"), null);
  }
});
