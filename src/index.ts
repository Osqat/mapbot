import path from "node:path";
import { readFileSync } from "node:fs";
import { Client, Events, GatewayIntentBits } from "discord.js";
import { createBackend } from "./backend";
import { command, createHandler } from "./bot";
import { openCache } from "./cache";
import { upload } from "./cdn";
import { createDrawer } from "./drawer";
import { createCdnLibrary } from "./library";
import { createCooldown, createPipeline } from "./pipeline";

const root = path.join(__dirname, "..");

function need(value: string | undefined, name: string): string {
  if (!value) {
    console.error(`${name} is not set. See mapbot/.env.example.`);
    process.exit(1);
  }
  return value;
}

const token = need(process.env.DISCORD_TOKEN, "DISCORD_TOKEN");
const dataDir = need(process.env.DATA_DIR, "DATA_DIR");
const cdn = { baseUrl: process.env.CDN_BASE_URL || "https://cdn.compuch.com", key: need(process.env.CDN_KEY, "CDN_KEY") };
const backend = createBackend({
  url: need(process.env.BC_SERVER_URL, "BC_SERVER_URL"), appId: need(process.env.BC_APP_ID, "BC_APP_ID"), secret: need(process.env.BC_APP_SECRET, "BC_APP_SECRET"), appVersion: need(process.env.BC_APP_VERSION, "BC_APP_VERSION"), dataDir,
});
const drawer = createDrawer(path.join(root, "art"));
const json = (file: string) => JSON.parse(readFileSync(path.join(root, file), "utf8"));

const pipeline = createPipeline({
  library: createCdnLibrary(cdn),
  backend,
  draw: drawer.draw,
  upload: level => upload(cdn, level),
  cache: openCache(path.join(dataDir, "cache.json")),
  // Saved links are redrawn when either the artwork or the drawing rules change.
  version: `${json("art/manifest.json").version}+${json("package.json").version}`,
});

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
client.on(Events.InteractionCreate, createHandler(pipeline, createCooldown(10_000)));
client.on(Events.Error, error => console.error("discord error", error.name));
client.once(Events.ClientReady, async ready => {
  await ready.application.commands.set([command]);
  console.log("mapbot ready");
});
client.login(token).catch(error => {
  console.error("Discord sign-in failed", error.name);
  process.exit(1);
});
