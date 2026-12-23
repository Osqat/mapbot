"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createCdnLibrary = createCdnLibrary;
/** Our own CDN: anything already uploaded for this code, by the game mods or by this bot. */
function createCdnLibrary(cfg, fetch = globalThis.fetch) {
    const base = cfg.baseUrl.replace(/\/+$/, "");
    return {
        async find(code) {
            try {
                const response = await fetch(`${base}/level?code=${code}`, {
                    headers: { authorization: `Bearer ${cfg.key}` }, signal: AbortSignal.timeout(35_000),
                });
                if (!response.ok)
                    return null;
                const level = (await response.json());
                if (!level || typeof level.url !== "string" || !level.url.startsWith(`${base}/l/`))
                    return null;
                return { url: level.url, name: typeof level.name === "string" ? level.name : "" };
            }
            catch {
                return null;
            }
        },
    };
}
