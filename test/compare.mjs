import sharp from "sharp";

const rgb = png => sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });

/** mean: average absolute channel difference (0-255). over40: share of pixels whose grey difference exceeds 40. */
export async function compare(a, b) {
  const [x, y] = await Promise.all([rgb(a), rgb(b)]);
  if (x.info.width !== y.info.width || x.info.height !== y.info.height) {
    throw new Error(`sizes differ: ${x.info.width}x${x.info.height} vs ${y.info.width}x${y.info.height}`);
  }
  let sum = 0, over = 0;
  for (let i = 0; i < x.data.length; i += 3) {
    const r = Math.abs(x.data[i] - y.data[i]);
    const g = Math.abs(x.data[i + 1] - y.data[i + 1]);
    const bl = Math.abs(x.data[i + 2] - y.data[i + 2]);
    sum += r + g + bl;
    if (0.299 * r + 0.587 * g + 0.114 * bl > 40) over++;
  }
  return { mean: sum / x.data.length, over40: over / (x.data.length / 3) };
}

/** Older game versions rounded the picture's sides differently, by up to 2 px. Trim both to what they share. */
export async function trimmed(a, b) {
  const [x, y] = await Promise.all([sharp(a).metadata(), sharp(b).metadata()]);
  const dw = x.width - y.width, dh = x.height - y.height;
  if (Math.abs(dw) > 2 || Math.abs(dh) > 2) throw new Error(`sizes differ: ${x.width}x${x.height} vs ${y.width}x${y.height}`);
  const width = Math.min(x.width, y.width), height = Math.min(x.height, y.height);
  const cut = (png, m) => sharp(png).extract({ left: (m.width - width) >> 1, top: (m.height - height) >> 1, width, height }).png().toBuffer();
  return Promise.all([cut(a, x), cut(b, y)]);
}
