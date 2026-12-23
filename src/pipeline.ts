// Code -> link: the CDN's picture or a remembered one if possible, otherwise downloaded, drawn and uploaded.
import { NotFound, Unreachable, type LevelInfo } from "./backend";
import type { Entry } from "./cache";
import { CdnError, visibleName, type Upload } from "./cdn";
import type { Drawn } from "./drawer";
import type { Listed } from "./library";
import { LevelError } from "./level/decode";

export class Busy extends Error {}
export class BadCode extends Error {}

export interface MapResult extends Entry { code: string; }

export interface Deps {
  version: string;
  library: { find(code: string): Promise<Listed | null> };
  backend: { getLevel(code: string): Promise<LevelInfo> };
  draw(file: Buffer): Promise<Drawn>;
  upload(level: Upload): Promise<string>;
  cache: { get(code: string, version: string): Entry | null; set(code: string, version: string, entry: Entry): void };
}

const WAITING = 20;

export function normaliseCode(input: string): string {
  const plain = input.replace(/[\s-]/g, "").toUpperCase();
  if (!/^[A-Z0-9]{8}$/.test(plain)) throw new BadCode("Not a level code");
  return `${plain.slice(0, 4)}-${plain.slice(4)}`;
}

export function createPipeline(deps: Deps) {
  const current = new Map<string, Promise<MapResult>>();
  let queue: Promise<unknown> = Promise.resolve();
  let jobs = 0;

  async function make(code: string): Promise<MapResult> {
    const level = await deps.backend.getLevel(code.replace("-", ""));
    const { png, missing, modifiers } = await deps.draw(level.file);
    const url = await deps.upload({ png, name: level.name, code, modifiers, created: level.created });
    try {
      deps.cache.set(code, deps.version, { url, name: level.name, missing });
    } catch {
      console.error("cache not saved");   // a full disk shouldn't lose a map that's already uploaded
    }
    return { url, name: level.name, code, missing };
  }

  return {
    async map(input: string): Promise<MapResult> {
      const code = normaliseCode(input);
      const listed = await deps.library.find(code);   // outside the queue: answered even while drawing
      if (listed) return { ...listed, code, missing: 0 };
      const saved = deps.cache.get(code, deps.version);
      if (saved) return { url: saved.url, name: saved.name, code, missing: saved.missing };
      let job = current.get(code);
      if (!job) {
        if (jobs > WAITING) throw new Busy("Queue is full");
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
export function createCooldown(ms: number, now: () => number = Date.now) {
  const last = new Map<string, number>();
  return (user: string): boolean => {
    const time = now();
    if (time - (last.get(user) ?? -Infinity) < ms) return false;
    if (last.size >= 10_000) for (const [id, at] of last) if (time - at >= ms) last.delete(id);
    last.set(user, time);
    return true;
  };
}

// Level names are other people's text: one line, no formatting, no live links or mentions.
function safeName(name: string): string {
  return [...(visibleName(name) || "Unnamed")].slice(0, 64).join("")
    .replace(/[\\*_~`|>#[\]()<-]/g, "\\$&")
    .replace(/:\/\//g, ":​//")
    .replace(/@/g, "@​");
}

const REPLIES: [new () => Error, string][] = [
  [BadCode, "That isn't a level code. It looks like ABCD-1234."],
  [NotFound, "No level found with that code."],
  [Unreachable, "Couldn't reach the game's servers. Try again in a bit."],
  [CdnError, "Drew the map, but couldn't upload it. Try again in a bit."],
  [LevelError, "That level can't be drawn."],
  [Busy, "I'm busy drawing other maps. Try again in a minute."],
];

export function replyText(outcome: MapResult | unknown): string {
  const result = outcome as MapResult;
  if (!(outcome instanceof Error) && result?.url) {
    const warning = /\/l\/[A-Za-z0-9_-]{10}$/.test(result.url)
      ? "\nLVLNet 2.0 compatibility is temporarily unavailable. Try /map again in a minute." : "";
    const incomplete = result.missing > 0 ? `\n${result.missing} pieces couldn't be drawn, so this picture is incomplete.` : "";
    return `**${safeName(result.name)}** (${result.code})\n${result.url}${incomplete}${warning}`;
  }
  return REPLIES.find(([kind]) => outcome instanceof kind)?.[1] ?? "Something went wrong. Try again in a bit.";
}
