"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CdnError = void 0;
exports.visibleName = visibleName;
exports.upload = upload;
class CdnError extends Error {
}
exports.CdnError = CdnError;
// The CDN's own rule (cdn/src/lib/text.ts): control and text-direction characters don't count. A name it would
// find empty is refused there, so it has to be found empty here too.
function visibleName(name) {
    return name.replace(/[\p{Cc}\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu, " ").replace(/\s+/g, " ").trim();
}
async function upload(cfg, level, fetch = globalThis.fetch) {
    const form = new FormData();
    form.set("image", new Blob([new Uint8Array(level.png)], { type: "image/png" }), `${level.code}.png`);
    form.set("name", visibleName(level.name) || "Unnamed");
    form.set("code", level.code);
    form.set("modifiers", level.modifiers.join("\n"));
    if (level.created !== null)
        form.set("created", String(level.created));
    let status = 0;
    try {
        const response = await fetch(`${cfg.baseUrl.replace(/\/+$/, "")}/level`, {
            method: "POST", body: form, headers: { Authorization: `Bearer ${cfg.key}` }, signal: AbortSignal.timeout(60_000),
        });
        status = response.status;
        const url = response.ok ? (await response.json()).url : undefined;
        if (typeof url === "string")
            return url;
    }
    catch {
        // Network errors and unreadable replies; their text could quote the request.
    }
    throw new CdnError(`Upload failed (${status || "no reply"})`);
}
