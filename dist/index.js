"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_path_1 = __importDefault(require("node:path"));
const node_fs_1 = require("node:fs");
const discord_js_1 = require("discord.js");
const backend_1 = require("./backend");
const bot_1 = require("./bot");
const cache_1 = require("./cache");
const cdn_1 = require("./cdn");
const drawer_1 = require("./drawer");
const library_1 = require("./library");
const pipeline_1 = require("./pipeline");
const root = node_path_1.default.join(__dirname, "..");
function need(value, name) {
    if (!value) {
        console.error(`${name} is not set. See mapbot/.env.example.`);
        process.exit(1);
    }
    return value;
}
const token = need(process.env.DISCORD_TOKEN, "DISCORD_TOKEN");
const dataDir = need(process.env.DATA_DIR, "DATA_DIR");
const cdn = { baseUrl: process.env.CDN_BASE_URL || "https://cdn.compuch.com", key: need(process.env.CDN_KEY, "CDN_KEY") };
const backend = (0, backend_1.createBackend)({
    url: need(process.env.BC_SERVER_URL, "BC_SERVER_URL"), appId: need(process.env.BC_APP_ID, "BC_APP_ID"), secret: need(process.env.BC_APP_SECRET, "BC_APP_SECRET"), appVersion: need(process.env.BC_APP_VERSION, "BC_APP_VERSION"), dataDir,
});
const drawer = (0, drawer_1.createDrawer)(node_path_1.default.join(root, "art"));
const json = (file) => JSON.parse((0, node_fs_1.readFileSync)(node_path_1.default.join(root, file), "utf8"));
const pipeline = (0, pipeline_1.createPipeline)({
    library: (0, library_1.createCdnLibrary)(cdn),
    backend,
    draw: drawer.draw,
    upload: level => (0, cdn_1.upload)(cdn, level),
    cache: (0, cache_1.openCache)(node_path_1.default.join(dataDir, "cache.json")),
    // Saved links are redrawn when either the artwork or the drawing rules change.
    version: `${json("art/manifest.json").version}+${json("package.json").version}`,
});
const client = new discord_js_1.Client({ intents: [discord_js_1.GatewayIntentBits.Guilds] });
client.on(discord_js_1.Events.InteractionCreate, (0, bot_1.createHandler)(pipeline, (0, pipeline_1.createCooldown)(10_000)));
client.on(discord_js_1.Events.Error, error => console.error("discord error", error.name));
client.once(discord_js_1.Events.ClientReady, async (ready) => {
    await ready.application.commands.set([bot_1.command]);
    console.log("mapbot ready");
});
client.login(token).catch(error => {
    console.error("Discord sign-in failed", error.name);
    process.exit(1);
});
