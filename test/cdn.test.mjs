import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "./helpers.mjs";

const { upload, CdnError } = load("cdn");
const cfg = { baseUrl: "https://cdn.example.test/", key: "key-very-secret" };
const level = { png: Buffer.from("PNG"), name: "Jungle run", code: "ABCD-1234", modifiers: ["Gravity: Low", "Jetpacks!"], created: 1700000000000 };

test("posts the level with its key and returns the link", async () => {
  let sent;
  const fetch = async (url, init) => {
    sent = { url, init };
    return Response.json({ id: "x", url: "https://cdn.example.test/l/x" });
  };
  assert.equal(await upload(cfg, level, fetch), "https://cdn.example.test/l/x");
  assert.equal(sent.url, "https://cdn.example.test/level");
  assert.equal(sent.init.headers.Authorization, "Bearer key-very-secret");
  const form = sent.init.body;
  assert.equal(await form.get("image").text(), "PNG");
  assert.equal(form.get("image").type, "image/png");
  assert.equal(form.get("name"), "Jungle run");
  assert.equal(form.get("code"), "ABCD-1234");
  assert.equal(form.get("modifiers"), "Gravity: Low\nJetpacks!");
  assert.equal(form.get("created"), "1700000000000");
});

test("a blank name is sent as Unnamed and an unknown date is left out", async () => {
  let form;
  await upload(cfg, { ...level, name: "  ", created: null, modifiers: [] }, async (url, init) => {
    form = init.body;
    return Response.json({ url: "https://cdn.example.test/l/y" });
  });
  assert.equal(form.get("name"), "Unnamed");
  assert.equal(form.has("created"), false);
});

test("every failure is a CdnError that keeps the key out", async () => {
  const failures = [401, 429, 503].map(status => async () => Response.json({ error: "no" }, { status }));
  failures.push(async () => { throw new Error("socket key-very-secret"); }, async () => Response.json({}), async () => new Response("<html>"));
  for (const fetch of failures) {
    const error = await upload(cfg, level, fetch).catch(e => e);
    assert.ok(error instanceof CdnError, String(error));
    assert.ok(!error.message.includes("very-secret"), error.message);
  }
});

test("a name made only of invisible characters is sent as Unnamed", async () => {
  for (const name of ["​", "‮", "\u0000\u0001", "⁦⁩", "‎ ‏"]) {
    let form;
    await upload(cfg, { ...level, name }, async (url, init) => {
      form = init.body;
      return Response.json({ url: "https://cdn.example.test/l/y" });
    });
    assert.equal(form.get("name"), "Unnamed", JSON.stringify(name));
  }
});
