"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.render = render;
const sharp_1 = __importDefault(require("sharp"));
const frame_1 = require("./frame");
const plan_1 = require("./plan");
const SUPERSAMPLE = 2;
/** The rectangle a part covers, in sprite pixels: its own, or a tiled area repeating the sprite. */
function area(draw, sprite) {
    const { tile, ppu } = draw.part;
    return tile ? [tile[0] * ppu, tile[1] * ppu] : [sprite.width, sprite.height];
}
/** Sprite pixel (y down) to the part's own units (y up). */
function spriteToUnits(draw, sprite) {
    const { part } = draw;
    const u = 1 / part.ppu;
    const fx = part.flip[0] ? -1 : 1, fy = part.flip[1] ? -1 : 1;
    // The exported image is the whole sprite rect (trimmed margins included), so `off` isn't applied again.
    const [width, height] = area(draw, sprite);
    const px = part.pivot[0] * (part.tile ? width : part.rect[0]);
    const py = part.pivot[1] * (part.tile ? height : part.rect[1]);
    return [u * fx, 0, -px * u * fx, 0, -u * fy, (height - py) * u * fy];
}
/**
 * Bilinear, on premultiplied colour so transparent neighbours don't leave a fringe.
 * `worldY` gives the world height of a canvas row, for the glow that rises from the bottom of a level.
 */
function paint(canvas, sprite, m, draw, worldY) {
    const [a, b, c, d, e, f] = m;
    const det = a * e - b * d;
    if (!det)
        return;
    const { tint, glow, part } = draw;
    const [width, height] = area(draw, sprite);
    const xs = [c, a * width + c, b * height + c, a * width + b * height + c];
    const ys = [f, d * width + f, e * height + f, d * width + e * height + f];
    const left = Math.max(0, Math.floor(Math.min(...xs))), right = Math.min(canvas.width, Math.ceil(Math.max(...xs)));
    const top = Math.max(0, Math.floor(Math.min(...ys))), bottom = Math.min(canvas.height, Math.ceil(Math.max(...ys)));
    const src = sprite.data, out = canvas.data, w = sprite.width, h = sprite.height;
    const wrap = part.tile !== null;
    // Tiles start at the bottom-left corner of the area.
    const shift = wrap ? h - (height % h) : 0;
    const texel = (i, size) => (wrap ? ((i % size) + size) % size : Math.min(size - 1, Math.max(0, i)));
    for (let y = top; y < bottom; y++) {
        let addR = 0, addG = 0, addB = 0;
        if (glow && glow.top > glow.bottom) {
            const t = 255 * Math.min(1, Math.max(0, (glow.top - worldY(y)) / (glow.top - glow.bottom)));
            addR = glow.color[0] * t;
            addG = glow.color[1] * t;
            addB = glow.color[2] * t;
        }
        for (let x = left; x < right; x++) {
            const dx = x + 0.5 - c, dy = y + 0.5 - f;
            const u = (e * dx - b * dy) / det, v = (a * dy - d * dx) / det;
            if (u < 0 || v < 0 || u >= width || v >= height)
                continue;
            const uu = u - 0.5, vv = v + shift - 0.5;
            const x0 = Math.floor(uu), y0 = Math.floor(vv);
            const tx = uu - x0, ty = vv - y0;
            let r = 0, g = 0, bl = 0, alpha = 0;
            for (let j = 0; j < 2; j++) {
                const sy = texel(y0 + j, h);
                for (let i = 0; i < 2; i++) {
                    const at = (sy * w + texel(x0 + i, w)) * 4;
                    const weight = (i ? tx : 1 - tx) * (j ? ty : 1 - ty) * src[at + 3];
                    r += src[at] * weight;
                    g += src[at + 1] * weight;
                    bl += src[at + 2] * weight;
                    alpha += weight;
                }
            }
            if (alpha <= 0)
                continue;
            const cover = (alpha / 255) * tint[3];
            const at = (y * canvas.width + x) * 4;
            out[at] = Math.min(255, (r / alpha) * tint[0] + addR) * cover + out[at] * (1 - cover);
            out[at + 1] = Math.min(255, (g / alpha) * tint[1] + addG) * cover + out[at + 1] * (1 - cover);
            out[at + 2] = Math.min(255, (bl / alpha) * tint[2] + addB) * cover + out[at + 2] * (1 - cover);
        }
    }
}
// The blank level darkens to black along its bottom edge, above the death pit.
const FADE_UNITS = 0.65;
function deathPitFade(canvas, s) {
    const rows = Math.round(FADE_UNITS * s);
    for (let i = 0; i < rows; i++) {
        const keep = i / rows;
        const from = (canvas.height - 1 - i) * canvas.width * 4;
        for (let at = from; at < from + canvas.width * 4; at += 4) {
            canvas.data[at] *= keep;
            canvas.data[at + 1] *= keep;
            canvas.data[at + 2] *= keep;
        }
    }
}
async function render(level, art) {
    const { bounds, width, height, scale } = (0, frame_1.frame)(level, art);
    const { draws, missing } = (0, plan_1.planDraws)(level, art);
    const s = scale * SUPERSAMPLE;
    const canvas = { width: width * SUPERSAMPLE, height: height * SUPERSAMPLE, data: Buffer.alloc(0) };
    canvas.data = Buffer.alloc(canvas.width * canvas.height * 4, 255);
    const [r, g, b] = (0, frame_1.sceneOf)(level, art).scene.background;
    for (let at = 0; at < canvas.data.length; at += 4) {
        canvas.data[at] = r;
        canvas.data[at + 1] = g;
        canvas.data[at + 2] = b;
    }
    const world = [s, 0, -bounds[0] * s, 0, -s, bounds[3] * s];
    for (const draw of draws) {
        const sprite = await art.sprite(draw.part.sprite);
        paint(canvas, sprite, (0, plan_1.multiply)(world, (0, plan_1.multiply)(draw.matrix, spriteToUnits(draw, sprite))), draw, y => bounds[3] - (y + 0.5) / s);
    }
    if ((0, frame_1.sceneOf)(level, art).scene === art.manifest.scenes.BlankLevel)
        deathPitFade(canvas, s);
    const png = await (0, sharp_1.default)(canvas.data, { raw: { width: canvas.width, height: canvas.height, channels: 4 } })
        .resize(width, height, { kernel: "linear" /* matches the game's softer edges */ })
        .removeAlpha()
        .png()
        .toBuffer();
    return { png, width, height, missing };
}
