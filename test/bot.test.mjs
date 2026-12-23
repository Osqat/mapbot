import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "./helpers.mjs";

const { createHandler, command } = load("bot");

function interaction(code = "ABCD-1234", user = "u1", secret = null) {
  const sent = [];
  return {
    sent, commandName: "map", user: { id: user }, isChatInputCommand: () => true,
    options: { getString: () => code, getBoolean: () => secret },
    deferReply: async opts => sent.push(["defer", opts]),
    editReply: async message => sent.push(["edit", message]),
    reply: async message => sent.push(["reply", message]),
  };
}
const pipeline = { map: async code => ({ url: "https://x.test/l/1", name: "N", code, missing: 0 }) };

test("registers /map with a required code and an optional secret", () => {
  assert.equal(command.name, "map");
  assert.deepEqual(command.options.map(o => [o.name, o.required]), [["code", true], ["secret", false]]);
});

test("replies publicly by default, and only to the sender with secret:true", async () => {
  const open = interaction(), hidden = interaction("ABCD-1234", "u1", true), no = interaction("ABCD-1234", "u1", false);
  for (const i of [open, hidden, no]) await createHandler(pipeline, () => true, () => {})(i);
  assert.deepEqual(open.sent[0][1], {});
  assert.deepEqual(no.sent[0][1], {});
  assert.equal(hidden.sent[0][1].flags, 64);
});

test("acknowledges at once, then posts the link without pinging anyone", async () => {
  const lines = [];
  const i = interaction();
  await createHandler(pipeline, () => true, line => lines.push(line))(i);
  assert.deepEqual(i.sent.map(s => s[0]), ["defer", "edit"]);
  assert.deepEqual(i.sent[1][1], { content: "**N** (ABCD-1234)\nhttps://x.test/l/1", allowedMentions: { parse: [] } });
  assert.match(lines[0], /^map ABCD-1234 ok \d+ms$/);
});

test("turns away a second request during the cooldown", async () => {
  const i = interaction();
  await createHandler(pipeline, () => false, () => {})(i);
  assert.equal(i.sent[0][0], "reply");
  assert.equal(i.sent[0][1].content, "One map every 10 seconds, please.");
});

test("a failure is logged by kind only, and typed text never reaches the log", async () => {
  const lines = [];
  const failing = createHandler({ map: async () => { throw new TypeError("internal detail"); } }, () => true, l => lines.push(l));
  const i = interaction(), junk = interaction("secret junk\nfake line");
  await failing(i);
  await failing(junk);
  assert.equal(i.sent[1][1].content, "Something went wrong. Try again in a bit.");
  assert.equal(junk.sent[1][1].content, "That isn't a level code. It looks like ABCD-1234.");
  assert.match(lines[0], /^map ABCD-1234 TypeError \d+ms$/);
  assert.match(lines[1], /^map \? BadCode \d+ms$/);
});

test("a reply Discord refuses doesn't take the bot down", async () => {
  const i = interaction();
  i.editReply = async () => { throw new Error("Unknown interaction"); };
  await createHandler(pipeline, () => true, () => {})(i);
});

test("only /map is active and describes LVLNet support", async () => {
  assert.ok(command.description.endsWith("This works with the LVLNet 2.0 bot as well!"));
  assert.ok(command.description.length <= 100);
  const i = interaction();
  i.commandName = "imgur";
  await createHandler(pipeline, () => true)(i);
  assert.deepEqual(i.sent, []);
});

test("warns on a plain CDN link only", () => {
  const { replyText } = load("pipeline");
  const item = { url: "https://cdn.compuch.com/l/Ab-cd_1234", name: "Map", code: "ABCD-1234", missing: 0 };
  assert.match(replyText(item), /temporarily unavailable/);
  assert.doesNotMatch(replyText({ ...item, url: item.url + "-HNesl00" }), /unavailable/);
});
