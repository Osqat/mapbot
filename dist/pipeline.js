"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BadCode = exports.Busy = void 0;
exports.normaliseCode = normaliseCode;
exports.createPipeline = createPipeline;
exports.createCooldown = createCooldown;
exports.replyText = replyText;
// Code -> link: the CDN's picture or a remembered one if possible, otherwise downloaded, drawn and uploaded.
const backend_1 = require("./backend");
const cdn_1 = require("./cdn");
const decode_1 = require("./level/decode");
class Busy extends Error {
}
exports.Busy = Busy;
class BadCode extends Error {
}
exports.BadCode = BadCode;
const WAITING = 20;
function normaliseCode(input) {
    const plain = input.replace(/[\s-]/g, "").toUpperCase();
    if (!/^[A-Z0-9]{8}$/.test(plain))
        throw new BadCode("Not a level code");
    return `${plain.slice(0, 4)}-${plain.slice(4)}`;
}
function createPipeline(deps) {
    const current = new Map();
    let queue = Promise.resolve();
    let jobs = 0;
    async function make(code) {
        const level = await deps.backend.getLevel(code.replace("-", ""));
        const { png, missing, modifiers } = await deps.draw(level.file);
        const url = await deps.upload({ png, name: level.name, code, modifiers, created: level.created });
        try {
            deps.cache.set(code, deps.version, { url, name: level.name, missing });
        }
        catch {
            console.error("cache not saved"); // a full disk shouldn't lose a map that's already uploaded
        }
        return { url, name: level.name, code, missing };
    }
    return {
        async map(input) {
            const code = normaliseCode(input);
            const listed = await deps.library.find(code); // outside the queue: answered even while drawing
            if (listed)
                return { ...listed, code, missing: 0 };
            const saved = deps.cache.get(code, deps.version);
            if (saved)
                return { url: saved.url, name: saved.name, code, missing: saved.missing };
            let job = current.get(code);
            if (!job) {
                if (jobs > WAITING)
                    throw new Busy("Queue is full");
                jobs++;
                job = queue.then(() => make(code)).finally(() => {
                    jobs--;
                    current.delete(code);
                });
                queue = job.catch(() => undefined);
                current.set(code, job);
            }
            return job;
        },
    };
}
/** True at most once per `ms` for each person. */
function createCooldown(ms, now = Date.now) {
    const last = new Map();
    return (user) => {
        const time = now();
        if (time - (last.get(user) ?? -Infinity) < ms)
            return false;
        if (last.size >= 10_000)
            for (const [id, at] of last)
                if (time - at >= ms)
                    last.delete(id);
        last.set(user, time);
        return true;
    };
}
// Level names are other people's text: one line, no formatting, no live links or mentions.
function safeName(name) {
    return [...((0, cdn_1.visibleName)(name) || "Unnamed")].slice(0, 64).join("")
        .replace(/[\\*_~`|>#[\]()<-]/g, "\\$&")
        .replace(/:\/\//g, ":​//")
        .replace(/@/g, "@​");
}
const REPLIES = [
    [BadCode, "That isn't a level code. It looks like ABCD-1234."],
    [backend_1.NotFound, "No level found with that code."],
    [backend_1.Unreachable, "Couldn't reach the game's servers. Try again in a bit."],
    [cdn_1.CdnError, "Drew the map, but couldn't upload it. Try again in a bit."],
    [decode_1.LevelError, "That level can't be drawn."],
    [Busy, "I'm busy drawing other maps. Try again in a minute."],
];
function replyText(outcome) {
    const result = outcome;
    if (!(outcome instanceof Error) && result?.url) {
        const warning = /\/l\/[A-Za-z0-9_-]{10}$/.test(result.url)
            ? "\nLVLNet 2.0 compatibility is temporarily unavailable. Try /map again in a minute." : "";
        const incomplete = result.missing > 0 ? `\n${result.missing} pieces couldn't be drawn, so this picture is incomplete.` : "";
        return `**${safeName(result.name)}** (${result.code})\n${result.url}${incomplete}${warning}`;
    }
    return REPLIES.find(([kind]) => outcome instanceof kind)?.[1] ?? "Something went wrong. Try again in a bit.";
}
