"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LevelError = void 0;
exports.decodeLevel = decodeLevel;
const fast_xml_parser_1 = require("fast-xml-parser");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { LZMA } = require("lzma/src/lzma_worker.js");
class LevelError extends Error {
}
exports.LevelError = LevelError;
// Level files are other people's input: every size is bounded before anything is allocated for it.
const MAX_FILE = 2_000_000;
const MAX_UNPACKED = 10_000_000;
const MAX_DICTIONARY = 64 * 1024 * 1024;
const MAX_BLOCKS = 20_000;
function unpack(file) {
    if (file.length < 14 || file.length > MAX_FILE)
        throw new LevelError("Level file has an impossible size");
    // LZMA "alone" header: properties, dictionary size (4 bytes), unpacked size (8 bytes).
    if (file.readUInt32LE(1) > MAX_DICTIONARY)
        throw new LevelError("Level file asks for too much memory");
    if (file.readBigUInt64LE(5) > BigInt(MAX_UNPACKED))
        throw new LevelError("Level file unpacks too large");
    return new Promise((resolve, reject) => {
        const fail = () => reject(new LevelError("Level file can't be unpacked"));
        try {
            LZMA.decompress(file, (result, error) => {
                if (error || result === null || result === undefined)
                    return fail();
                resolve(typeof result === "string" ? result : Buffer.from(Uint8Array.from(result)).toString("utf8"));
            });
        }
        catch {
            fail();
        }
    });
}
const parser = new fast_xml_parser_1.XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "",
    parseAttributeValue: false,
    isArray: name => name === "block" || name === "moved" || name === "destroyed",
});
const num = (value, fallback = 0) => {
    const n = Number(value ?? fallback);
    return Number.isFinite(n) ? n : fallback;
};
function toBlock(a) {
    return {
        sceneID: a.sceneID, blockID: num(a.blockID, -1),
        x: num(a.pX), y: num(a.pY), z: num(a.pZ),
        rx: num(a.rX), ry: num(a.rY), rz: num(a.rZ),
        sx: num(a.sX, 1), sy: num(a.sY, 1),
        color: a.colR === undefined ? null : [num(a.colR), num(a.colG), num(a.colB)],
        parentID: a.parentID, mainID: a.mainID, subElement: a.subElementName,
        damage: num(a.damageLevel), placeableID: num(a.placeableID, -1),
    };
}
const toMoved = (a) => ({
    path: a.path, x: num(a.pX), y: num(a.pY), rz: num(a.rZ), sx: num(a.sX, 1), sy: num(a.sY, 1),
});
async function decodeLevel(file) {
    const xml = (await unpack(file)).replace(/^﻿/, "");
    let scene;
    try {
        scene = parser.parse(xml)?.scene;
    }
    catch {
        scene = undefined;
    }
    if (!scene?.levelSceneName)
        throw new LevelError("That file isn't a level");
    const blocks = scene.block ?? [];
    if (blocks.length > MAX_BLOCKS)
        throw new LevelError("Level has too many pieces");
    const { "": _ignored, ...mods } = (scene.mods ?? {});
    return {
        scene: scene.levelSceneName,
        background: scene.customLevelBackground === undefined ? null : num(scene.customLevelBackground),
        blocks: blocks.map(toBlock),
        moved: (scene.moved ?? []).map(toMoved),
        destroyed: (scene.destroyed ?? []).map(d => d.path),
        mods,
    };
}
