export class CdnError extends Error {}

export interface Upload { png: Buffer; name: string; code: string; modifiers: string[]; created: number | null; }

// The CDN's own rule (cdn/src/lib/text.ts): control and text-direction characters don't count. A name it would
// find empty is refused there, so it has to be found empty here too.
export function visibleName(name: string): string {
  return name.replace(/[\p{Cc}\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu, " ").replace(/\s+/g, " ").trim();
}

export async function upload(cfg: { baseUrl: string; key: string }, level: Upload,
  fetch: typeof globalThis.fetch = globalThis.fetch): Promise<string> {
  const form = new FormData();
  form.set("image", new Blob([new Uint8Array(level.png)], { type: "image/png" }), `${level.code}.png`);
  form.set("name", visibleName(level.name) || "Unnamed");
  form.set("code", level.code);
  form.set("modifiers", level.modifiers.join("\n"));
  if (level.created !== null) form.set("created", String(level.created));

  let status = 0;
  try {
    const response = await fetch(`${cfg.baseUrl.replace(/\/+$/, "")}/level`, {
      method: "POST", body: form, headers: { Authorization: `Bearer ${cfg.key}` }, signal: AbortSignal.timeout(60_000),
    });
    status = response.status;
    const url = response.ok ? ((await response.json()) as { url?: unknown }).url : undefined;
    if (typeof url === "string") return url;
  } catch {
    // Network errors and unreadable replies; their text could quote the request.
  }
  throw new CdnError(`Upload failed (${status || "no reply"})`);
}
