import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import type { Manifest } from "../types";

export interface Raw { data: Buffer; width: number; height: number; }
export interface Art { manifest: Manifest; sprite(name: string): Promise<Raw>; }

export async function loadArt(dir: string): Promise<Art> {
  const manifest = JSON.parse(await readFile(join(dir, "manifest.json"), "utf8")) as Manifest;
  const sprites = new Map<string, Promise<Raw>>();
  return {
    manifest,
    sprite(name) {
      let found = sprites.get(name);
      if (!found) {
        found = sharp(join(dir, "sprites", `${name}.png`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
          .then(({ data, info }) => ({ data, width: info.width, height: info.height }));
        sprites.set(name, found);
      }
      return found;
    },
  };
}
