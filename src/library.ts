// Where a level may already have a picture, so none needs making: our CDN.
export interface Listed { url: string; name: string; }

/** Our own CDN: anything already uploaded for this code, by the game mods or by this bot. */
export function createCdnLibrary(cfg: { baseUrl: string; key: string }, fetch: typeof globalThis.fetch = globalThis.fetch) {
  const base = cfg.baseUrl.replace(/\/+$/, "");
  return {
    async find(code: string): Promise<Listed | null> {
      try {
        const response = await fetch(`${base}/level?code=${code}`, {
          headers: { authorization: `Bearer ${cfg.key}` }, signal: AbortSignal.timeout(35_000),
        });
        if (!response.ok) return null;
        const level = (await response.json()) as { url?: unknown; name?: unknown } | null;
        if (!level || typeof level.url !== "string" || !level.url.startsWith(`${base}/l/`)) return null;
        return { url: level.url, name: typeof level.name === "string" ? level.name : "" };
      } catch {
        return null;
      }
    },
  };
}
