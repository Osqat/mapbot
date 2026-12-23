import type { Block, Level, Lighting, Part } from "../types";
import type { Art } from "./art";
import { sceneOf } from "./frame";

export type Matrix = [number, number, number, number, number, number];
/** `matrix` takes the part's own units (y up) to world units. */
/** `from` is "block" for a placed piece, "scenery", "background", or the name of a level object (GoalBlock...). */
export interface Draw { part: Part; matrix: Matrix; tint: [number, number, number, number]; from: string;
  glow: Lighting["gradient"]; }

/** a then b: applies b first. */
export function multiply(a: Matrix, b: Matrix): Matrix {
  return [
    a[0] * b[0] + a[1] * b[3], a[0] * b[1] + a[1] * b[4], a[0] * b[2] + a[1] * b[5] + a[2],
    a[3] * b[0] + a[4] * b[3], a[3] * b[1] + a[4] * b[4], a[3] * b[2] + a[4] * b[5] + a[5],
  ];
}

const flipped = (angle: number) => Math.abs((((angle % 360) + 360) % 360) - 180) < 1;
// A piece of a multi-part hazard: it exists only if the level saved it.
const REMOVABLE = /Piece(\d+|_SetPiece)?$/;

type Placed = Pick<Block, "x" | "y" | "rz" | "sx" | "sy" | "rx" | "ry">;

function placement(block: Placed): Matrix {
  const radians = (block.rz * Math.PI) / 180;
  const c = Math.cos(radians), s = Math.sin(radians);
  const sx = block.sx * (flipped(block.ry) ? -1 : 1);
  const sy = block.sy * (flipped(block.rx) ? -1 : 1);
  return [c * sx, -s * sy, block.x, s * sx, c * sy, block.y];
}

const BLUE_SKY = 1;

// The pieces' shader doubles the tint, so 0.5 means unchanged. Lit sprites then take the level's light.
function drawOf(part: Part, matrix: Matrix, custom: Block["color"], lighting: Lighting, from: string): Draw {
  const [r, g, b] = custom && part.tintable ? custom : part.color;
  const base = part.shader === "additive" ? [r, g, b].map(c => Math.min(1, 2 * c)) : [r, g, b];
  const [lr, lg, lb] = part.shader === "unlit" ? [1, 1, 1] : lighting.light;
  return {
    part, matrix, from, tint: [base[0] * lr, base[1] * lg, base[2] * lb, part.color[3]],
    glow: part.shader === "additive" ? lighting.gradient : null,
  };
}

// A level's own goal, once moved, is saved as a piece that keeps its small scene ID; pieces bought from the
// book get IDs in the millions.
const ORIGINAL_ID_LIMIT = 1_000_000;

const movedAsPiece = (level: Level, art: Art, name: string) => level.blocks.some(b =>
  b.placeableID >= 0 && b.placeableID < ORIGINAL_ID_LIMIT && art.manifest.pieces[b.blockID]?.name === name);

export function planDraws(level: Level, art: Art): { draws: Draw[]; missing: number } {
  const byScene = new Map(level.blocks.map(b => [b.sceneID, b]));
  const queued: { draw: Draw; position: number }[] = [];
  const { scene, known } = sceneOf(level, art);
  let missing = known ? 0 : 1;
  // Only the blank level has a chosen background; the themes bring their own art and light.
  const background = scene === art.manifest.scenes.BlankLevel
    ? art.manifest.backgrounds[String(level.background || BLUE_SKY)] ?? art.manifest.backgrounds[String(BLUE_SKY)]
    : undefined;
  const lighting: Lighting = background ?? scene;

  level.blocks.forEach((block, position) => {
    const main = block.subElement ? byScene.get(block.mainID ?? "") : block;
    const parts = main && art.manifest.pieces[main.blockID]?.parts;
    if (!parts?.length) {
      missing++;
      return;
    }
    const place = placement(block);
    for (const part of parts) {
      let m = part.m;
      if (block.subElement) {
        if (part.piece !== block.subElement) continue;
        m = [m[0], m[1], m[2] - part.pieceOrigin[0], m[3], m[4], m[5] - part.pieceOrigin[1]];
      } else if (part.piece && REMOVABLE.test(part.piece)) {
        continue;
      }
      queued.push({ draw: drawOf(part, multiply(place, m), block.color, lighting, "block"), position });
    }
  });

  // The level's own goal, start and walls, where the level left them.
  for (const [name, object] of Object.entries(scene.objects)) {
    if (level.destroyed.includes(name) || movedAsPiece(level, art, name)) continue;
    const moved = level.moved.find(m => m.path === name);
    const place = placement(moved ? { ...moved, rx: 0, ry: 0 } : { x: object.x, y: object.y, rz: 0, sx: 1, sy: 1, rx: 0, ry: 0 });
    for (const part of object.parts) {
      queued.push({ draw: drawOf(part, multiply(place, part.m), null, lighting, name), position: -1 });
    }
  }

  for (const part of scene.scenery) {
    if (level.destroyed.includes(part.path.split("/")[0])) continue;
    queued.push({ draw: drawOf(part, part.m, null, lighting, "scenery"), position: -1 });
  }
  for (const part of background?.parts ?? []) {
    queued.push({ draw: drawOf(part, part.m, null, lighting, "background"), position: -2 });
  }

  queued.sort((a, b) =>
    a.draw.part.layer - b.draw.part.layer || a.draw.part.order - b.draw.part.order ||
    b.draw.part.z - a.draw.part.z || a.position - b.position);
  return { draws: queued.map(q => q.draw), missing };
}
