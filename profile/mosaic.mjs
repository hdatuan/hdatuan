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

// Rasterize the sampled squares together so browser antialiasing cannot put
// theme-colored seams through the fine lettering at README display sizes.
export async function badgeArtwork(file) {
  const cells = 144, tile = 4, width = cells * tile;
  const samples = await sharp(at(file)).rotate().toColourspace('srgb').ensureAlpha()
    .resize(cells, cells, { fit: 'contain', background: '#00000000' }).raw().toBuffer();
  const raw = { width, height: width, channels: 4 };
  const pixels = Buffer.alloc(width * width * 4);
  for (let y = 0; y < width; y++) {
    for (let x = 0; x < width; x++) {
      const pos = (y * width + x) * 4;
      const src = (Math.floor(y / tile) * cells + Math.floor(x / tile)) * 4;
      samples.copy(pixels, pos, src, src + 4);
      const corner = (x % tile === 0 || x % tile === tile - 1) && (y % tile === 0 || y % tile === tile - 1);
      if (corner) pixels[pos + 3] = Math.round(pixels[pos + 3] * .85);
    }
  }
  const png = await sharp(pixels, { raw }).png().toBuffer();
  // Move a staircase across the mask in single-cell increments.
  const shutter = 'M0 0H324V144H-48' + 'v-3h1'.repeat(48) + 'Z';
  return `<svg x="104" y="20" width="202" height="202" viewBox="0 0 144 144" overflow="hidden">
<defs>
  <image id="badge" width="144" height="144" href="data:image/png;base64,${png.toString('base64')}"/>
  <mask id="reveal" maskUnits="userSpaceOnUse" x="0" y="0" width="144" height="144">
    <rect width="144" height="144" fill="white"/><path class="shutter" fill="black" d="${shutter}"/>
  </mask>
  <mask id="outline" style="mask-type:alpha"><use href="#badge"/></mask>
  <linearGradient id="shine"><stop stop-color="white" stop-opacity="0"/><stop offset=".5" stop-color="white" stop-opacity=".23"/><stop offset="1" stop-color="white" stop-opacity="0"/></linearGradient>
</defs>
<style>
.shutter,.gloss{opacity:0}
@media (prefers-reduced-motion:no-preference){
  .shutter{opacity:1;animation:uncover 12s infinite}
  .gloss{animation:shine 12s ease-in-out infinite}
}
@keyframes uncover{0%,1%{transform:translateX(0);animation-timing-function:steps(192,end)}16%,85%{transform:translateX(192px);animation-timing-function:steps(192,end)}96%,100%{transform:translateX(0)}}
@keyframes shine{0%,18%{transform:translateX(0);opacity:0}20%{opacity:1}35%,100%{transform:translateX(200px);opacity:0}}
</style>
<g mask="url(#reveal)"><use href="#badge"/><g mask="url(#outline)"><rect class="gloss" x="-52" width="48" height="144" fill="url(#shine)"/></g></g>
</svg>`;
}
