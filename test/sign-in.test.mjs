import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { signIn } from "../tools/sign-in.mjs";

test("saves the CDN key to .env without ever showing it", async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "mapbot-")), ".env");
  fs.writeFileSync(file, "A=1\nCDN_KEY=old\nB=2\n");
  const replies = [
    { code: "ABCD-EFGH", deviceId: "d".repeat(32), verifyUrl: "https://cdn.test/connect/ABCD-EFGH", expiresIn: 600, interval: 2 },
    { status: "pending" },
    { status: "approved", token: "the-new-key", username: "osq" },
  ];
  const lines = [];
  await signIn({ base: "https://cdn.test", envFile: file, fetch: async () => Response.json(replies.shift()),
    log: l => lines.push(l), wait: async () => {} });
  assert.equal(fs.readFileSync(file, "utf8"), "A=1\nB=2\nCDN_KEY=the-new-key\n");
  assert.ok(lines.join("\n").includes("ABCD-EFGH"));
  assert.ok(!lines.join("\n").includes("the-new-key") && !lines.join("\n").includes("d".repeat(32)));
});

test("a cancelled sign-in changes nothing", async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "mapbot-")), ".env");
  const replies = [{ code: "ABCD-EFGH", deviceId: "d", verifyUrl: "u", expiresIn: 600, interval: 2 }, { status: "denied" }];
  await assert.rejects(signIn({ base: "https://cdn.test", envFile: file, fetch: async () => Response.json(replies.shift()),
    log: () => {}, wait: async () => {} }), /denied/);
  assert.equal(fs.existsSync(file), false);
});
