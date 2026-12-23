import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
export const load = name => require(`../dist/${name}.js`);

export function level(blocks, extra = {}) {
  return {
    scene: "BlankLevel", background: null, moved: [], destroyed: [], mods: {}, ...extra,
    blocks: blocks.map((b, i) => ({
      sceneID: String(i), x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, color: null, damage: 0, ...b,
    })),
  };
}
export const one = block => level([block]);
const wall = (path, x, y) => ({ path, x, y, rz: 0, sx: 1, sy: 1 });
export const withWalls = (left, right) => level([], { moved: [wall("LeftWall", left, 2), wall("RightWall", right, 2)] });
