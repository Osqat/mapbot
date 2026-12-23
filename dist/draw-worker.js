"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// Runs on its own thread: drawing takes seconds of solid work, and Discord needs an answer within three.
const node_worker_threads_1 = require("node:worker_threads");
const decode_1 = require("./level/decode");
const modifiers_1 = require("./modifiers");
const art_1 = require("./render/art");
const raster_1 = require("./render/raster");
const art = (0, art_1.loadArt)(node_worker_threads_1.workerData);
node_worker_threads_1.parentPort.on("message", async (file) => {
    try {
        const level = await (0, decode_1.decodeLevel)(Buffer.from(file));
        const { png, missing } = await (0, raster_1.render)(level, await art);
        node_worker_threads_1.parentPort.postMessage({ png, missing, modifiers: (0, modifiers_1.modifierLines)(level.mods) });
    }
    catch (error) {
        // Classes don't survive the trip between threads.
        node_worker_threads_1.parentPort.postMessage({ error: error instanceof decode_1.LevelError ? error.message : String(error?.message), level: error instanceof decode_1.LevelError });
    }
});
