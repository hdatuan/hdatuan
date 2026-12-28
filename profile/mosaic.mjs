import sharp from 'sharp';
import { at } from './io.mjs';
import { anim } from './svg.mjs';

// Remove only background pixels connected to a border. Interior face details survive.
function clearBackdrop(data, width, height) {
  const reference = data.subarray(0, 3).slice();
  const pending = [];
  function visit(i) {
    const p = i * 4;
    if (!data[p + 3]) return;
    if (Math.hypot(data[p] - reference[0], data[p + 1] - reference[1], data[p + 2] - reference[2]) > 48) return;
    data[p + 3] = 0;
    pending.push(i);
  }
  for (let x = 0; x < width; x++) { visit(x); visit((height - 1) * width + x); }
  for (let y = 0; y < height; y++) { visit(y * width); visit(y * width + width - 1); }
  while (pending.length) {
    const i = pending.pop();
    if (i % width) visit(i - 1);
    if (i % width < width - 1) visit(i + 1);
    if (i >= width) visit(i - width);
    if (i < width * (height - 1)) visit(i + width);
  }
}

export async function sample(file, resolution, crop) {
  let input = sharp(at(file)).rotate().toColourspace('srgb').ensureAlpha();
  if (crop) {
    const { data, info } = await input.raw().toBuffer({ resolveWithObject: true });
    clearBackdrop(data, info.width, info.height);
    const size = Math.round(Math.min(info.width, info.height) * crop.size);
    const left = Math.min(info.width - size, Math.round(info.width * crop.left));
    const top = Math.min(info.height - size, Math.round(info.height * crop.top));
    input = sharp(data, { raw: info }).extract({ left, top, width: size, height: size });
  }
  const pixels = await input.resize(resolution, resolution, {
    fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 }
  }).raw().toBuffer();
  const cells = [];
  for (let i = 0; i < resolution ** 2; i++) {
    const p = i * 4;
    if (pixels[p + 3] < 32) continue;
    const luminance = (0.2126 * pixels[p] + 0.7152 * pixels[p + 1] + 0.0722 * pixels[p + 2]) / 255;
    cells.push({ x: i % resolution, y: Math.floor(i / resolution),
      tone: Math.min(6, Math.round(luminance * 6)), alpha: Math.round(pixels[p + 3] / 255 * 4) / 4 });
  }
  return { cells, resolution };
}

// Collect each wavefront into paths. One square is one subpath, so a badge can
// retain thousands of samples without requiring thousands of animated DOM nodes.
export function mosaic(sample, x, y, size, palette) {
  const { resolution, cells } = sample;
  const groups = new Map();
  for (const cell of cells) {
    const band = Math.floor((cell.x + cell.y * 0.30) / resolution * 40);
    if (!groups.has(band)) groups.set(band, new Map());
    const shades = groups.get(band);
    const key = cell.tone + ':' + cell.alpha;
    if (!shades.has(key)) shades.set(key, []);
    shades.get(key).push(`M${cell.x} ${cell.y}h.76v.76h-.76z`);
  }
  const waves = [];
  for (const [band, shades] of groups) {
    let paths = '';
    for (const [key, d] of shades) {
      const [tone, alpha] = key.split(':');
      paths += `<path color="${palette[tone]}" opacity="${alpha}" d="${d.join('')}"/>`;
    }
    waves.push(anim(paths, band * 26, 'pixel'));
  }
  return `<g transform="translate(${x} ${y}) scale(${size / resolution})" fill="currentColor" stroke="currentColor" stroke-width=".12" stroke-linejoin="round">${waves.join('')}</g>`;
}
