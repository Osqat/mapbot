import { LevelError } from "../level/decode";
import type { Level } from "../types";
import type { Art } from "./art";

const MAX_PIXELS_PER_UNIT = 50;
const MAX_SIDE = 2048;
const MAX_UNITS = 1000;
const WALL_INSET = 4.5;

export interface Frame { bounds: [number, number, number, number]; width: number; height: number; scale: number; }

export function sceneOf(level: Level, art: Art) {
  const own = art.manifest.scenes[level.scene];
  return { scene: own ?? art.manifest.scenes.BlankLevel, known: Boolean(own) };
}

export function frame(level: Level, art: Art): Frame {
  const { scene } = sceneOf(level, art);
  let bounds = scene.bounds;
  if (!bounds) {
    const wall = (name: string): [number, number] => {
      const moved = level.moved.find(m => m.path === name);
      return moved ? [moved.x, moved.y] : scene.walls[name];
    };
    bounds = [
      wall("LeftWall")[0] + WALL_INSET, wall("DeathPit")[1] + WALL_INSET,
      wall("RightWall")[0] - WALL_INSET, wall("Ceiling")[1] - WALL_INSET,
    ];
  }
  const w = bounds[2] - bounds[0];
  const h = bounds[3] - bounds[1];
  if (!(w > 0 && h > 0 && w <= MAX_UNITS && h <= MAX_UNITS)) throw new LevelError("Level has an impossible size");
  return view(bounds, w, h);
}

/** Picture size and camera view exactly as the game's screenshot works them out, in its 32-bit floats. */
function view(bounds: Frame["bounds"], w: number, h: number): Frame {
  const f = Math.fround;
  let scale = MAX_PIXELS_PER_UNIT;
  let width = Math.ceil(f(f(w) * scale)), height = Math.ceil(f(f(h) * scale));
  for (const side of ["width", "height"] as const) {
    const long = side === "width" ? width : height;
    if (long <= MAX_SIDE) continue;
    const shrink = f(MAX_SIDE / long);
    width = Math.ceil(f(width * shrink));
    height = Math.ceil(f(height * shrink));
    scale = f(scale * shrink);
  }
  width += width % 2;
  height += height % 2;
  const cx = (bounds[0] + bounds[2]) / 2, cy = (bounds[1] + bounds[3]) / 2;
  const halfW = width / 2 / scale, halfH = height / 2 / scale;
  return { bounds: [cx - halfW, cy - halfH, cx + halfW, cy + halfH], width, height, scale };
}
