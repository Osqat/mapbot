"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sceneOf = sceneOf;
exports.frame = frame;
const decode_1 = require("../level/decode");
const MAX_PIXELS_PER_UNIT = 50;
const MAX_SIDE = 2048;
const MAX_UNITS = 1000;
const WALL_INSET = 4.5;
function sceneOf(level, art) {
    const own = art.manifest.scenes[level.scene];
    return { scene: own ?? art.manifest.scenes.BlankLevel, known: Boolean(own) };
}
function frame(level, art) {
    const { scene } = sceneOf(level, art);
    let bounds = scene.bounds;
    if (!bounds) {
        const wall = (name) => {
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
    if (!(w > 0 && h > 0 && w <= MAX_UNITS && h <= MAX_UNITS))
        throw new decode_1.LevelError("Level has an impossible size");
    return view(bounds, w, h);
}
/** Picture size and camera view exactly as the game's screenshot works them out, in its 32-bit floats. */
function view(bounds, w, h) {
    const f = Math.fround;
    let scale = MAX_PIXELS_PER_UNIT;
    let width = Math.ceil(f(f(w) * scale)), height = Math.ceil(f(f(h) * scale));
    for (const side of ["width", "height"]) {
        const long = side === "width" ? width : height;
        if (long <= MAX_SIDE)
            continue;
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
