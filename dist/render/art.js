"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadArt = loadArt;
const promises_1 = require("node:fs/promises");
const node_path_1 = require("node:path");
const sharp_1 = __importDefault(require("sharp"));
async function loadArt(dir) {
    const manifest = JSON.parse(await (0, promises_1.readFile)((0, node_path_1.join)(dir, "manifest.json"), "utf8"));
    const sprites = new Map();
    return {
        manifest,
        sprite(name) {
            let found = sprites.get(name);
            if (!found) {
                found = (0, sharp_1.default)((0, node_path_1.join)(dir, "sprites", `${name}.png`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
                    .then(({ data, info }) => ({ data, width: info.width, height: info.height }));
                sprites.set(name, found);
            }
            return found;
        },
    };
}
