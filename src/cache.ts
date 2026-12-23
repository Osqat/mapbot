// Code -> link, so a map is drawn and uploaded once. One small JSON file.
import fs from "node:fs";
import path from "node:path";

export interface Entry { url: string; name: string; missing: number; }

export function openCache(file: string) {
  let entries: Record<string, Entry & { version: string }> = {};
  try {
    const saved = JSON.parse(fs.readFileSync(file, "utf8"));
    if (saved && typeof saved === "object" && !Array.isArray(saved)) entries = saved;
  } catch {
    // Missing or damaged: every map is simply drawn again.
  }
  return {
    get(code: string, version: string): Entry | null {
      const found = entries[code];
      if (!found || found.version !== version) return null;
      return { url: found.url, name: found.name, missing: found.missing };
    },
    set(code: string, version: string, entry: Entry): void {
      entries[code] = { ...entry, version };
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(`${file}.tmp`, JSON.stringify(entries));
      fs.renameSync(`${file}.tmp`, file);
    },
  };
}
