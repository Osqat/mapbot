import path from "node:path";
import { Worker } from "node:worker_threads";
import { LevelError } from "./level/decode";

export interface Drawn { png: Buffer; missing: number; modifiers: string[]; }

/** Draws one level at a time on a worker thread. A drawing that hangs or crashes costs the thread, not the bot. */
export function createDrawer(artDir: string, timeout = 60_000) {
  let worker: Worker | undefined;
  let queue: Promise<unknown> = Promise.resolve();

  function start(): Worker {
    const started = new Worker(path.join(__dirname, "draw-worker.js"), { workerData: path.resolve(artDir) });
    started.on("exit", () => { if (worker === started) worker = undefined; });
    started.on("error", () => {});
    started.unref();
    return started;
  }

  function one(file: Buffer): Promise<Drawn> {
    const current = (worker ??= start());
    return new Promise((resolve, reject) => {
      const finish = (settle: () => void) => {
        clearTimeout(timer);
        current.off("message", done).off("error", crashed).off("exit", died);
        settle();
      };
      const drop = (error: Error) => finish(() => {
        if (worker === current) worker = undefined;
        void current.terminate();
        reject(error);
      });
      const done = (reply: { png?: Uint8Array; missing: number; modifiers: string[]; error?: string; level?: boolean }) => finish(() => {
        if (reply.png) resolve({ png: Buffer.from(reply.png), missing: reply.missing, modifiers: reply.modifiers });
        else reject(reply.level ? new LevelError(reply.error) : new Error(reply.error));
      });
      const crashed = () => drop(new LevelError("Drawing the level crashed"));
      const died = () => drop(new LevelError("Drawing the level stopped"));
      const timer = setTimeout(() => drop(new LevelError("Drawing the level took too long")), timeout);
      current.on("message", done).on("error", crashed).on("exit", died);
      current.postMessage(file);
    });
  }

  return {
    draw(file: Buffer): Promise<Drawn> {
      const drawn = queue.then(() => one(file));
      queue = drawn.catch(() => undefined);
      return drawn;
    },
    close(): void {
      void worker?.terminate();
      worker = undefined;
    },
  };
}
