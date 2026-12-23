// Runs on its own thread: drawing takes seconds of solid work, and Discord needs an answer within three.
import { parentPort, workerData } from "node:worker_threads";
import { decodeLevel, LevelError } from "./level/decode";
import { modifierLines } from "./modifiers";
import { loadArt } from "./render/art";
import { render } from "./render/raster";

const art = loadArt(workerData as string);

parentPort!.on("message", async (file: Uint8Array) => {
  try {
    const level = await decodeLevel(Buffer.from(file));
    const { png, missing } = await render(level, await art);
    parentPort!.postMessage({ png, missing, modifiers: modifierLines(level.mods) });
  } catch (error) {
    // Classes don't survive the trip between threads.
    parentPort!.postMessage({ error: error instanceof LevelError ? error.message : String((error as Error)?.message), level: error instanceof LevelError });
  }
});
