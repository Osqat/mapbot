"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createDrawer = createDrawer;
const node_path_1 = __importDefault(require("node:path"));
const node_worker_threads_1 = require("node:worker_threads");
const decode_1 = require("./level/decode");
/** Draws one level at a time on a worker thread. A drawing that hangs or crashes costs the thread, not the bot. */
function createDrawer(artDir, timeout = 60_000) {
    let worker;
    let queue = Promise.resolve();
    function start() {
        const started = new node_worker_threads_1.Worker(node_path_1.default.join(__dirname, "draw-worker.js"), { workerData: node_path_1.default.resolve(artDir) });
        started.on("exit", () => { if (worker === started)
            worker = undefined; });
        started.on("error", () => { });
        started.unref();
        return started;
    }
    function one(file) {
        const current = (worker ??= start());
        return new Promise((resolve, reject) => {
            const finish = (settle) => {
                clearTimeout(timer);
                current.off("message", done).off("error", crashed).off("exit", died);
                settle();
            };
            const drop = (error) => finish(() => {
                if (worker === current)
                    worker = undefined;
                void current.terminate();
                reject(error);
            });
            const done = (reply) => finish(() => {
                if (reply.png)
                    resolve({ png: Buffer.from(reply.png), missing: reply.missing, modifiers: reply.modifiers });
                else
                    reject(reply.level ? new decode_1.LevelError(reply.error) : new Error(reply.error));
            });
            const crashed = () => drop(new decode_1.LevelError("Drawing the level crashed"));
            const died = () => drop(new decode_1.LevelError("Drawing the level stopped"));
            const timer = setTimeout(() => drop(new decode_1.LevelError("Drawing the level took too long")), timeout);
            current.on("message", done).on("error", crashed).on("exit", died);
            current.postMessage(file);
        });
    }
    return {
        draw(file) {
            const drawn = queue.then(() => one(file));
            queue = drawn.catch(() => undefined);
            return drawn;
        },
        close() {
            void worker?.terminate();
            worker = undefined;
        },
    };
}
