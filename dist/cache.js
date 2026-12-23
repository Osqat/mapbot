"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.openCache = openCache;
// Code -> link, so a map is drawn and uploaded once. One small JSON file.
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
function openCache(file) {
    let entries = {};
    try {
        const saved = JSON.parse(node_fs_1.default.readFileSync(file, "utf8"));
        if (saved && typeof saved === "object" && !Array.isArray(saved))
            entries = saved;
    }
    catch {
        // Missing or damaged: every map is simply drawn again.
    }
    return {
        get(code, version) {
            const found = entries[code];
            if (!found || found.version !== version)
                return null;
            return { url: found.url, name: found.name, missing: found.missing };
        },
        set(code, version, entry) {
            entries[code] = { ...entry, version };
            node_fs_1.default.mkdirSync(node_path_1.default.dirname(file), { recursive: true });
            node_fs_1.default.writeFileSync(`${file}.tmp`, JSON.stringify(entries));
            node_fs_1.default.renameSync(`${file}.tmp`, file);
        },
    };
}
