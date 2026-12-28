import { readFile } from 'node:fs/promises';
import subsetFont from 'subset-font';
import * as icons from 'simple-icons';

const fontRoot = new URL('../node_modules/@fontsource/jetbrains-mono/', import.meta.url);
const font = await readFile(new URL('files/jetbrains-mono-latin-400-normal.woff2', fontRoot));
const license = await readFile(new URL('LICENSE', fontRoot), 'utf8');
const fonts = new Map();
const bySlug = new Map(Object.values(icons).filter(icon => icon.slug).map(icon => [icon.slug, icon.path]));

export const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
export const rect = (x, y, w, h, fill, radius = 0, stroke = 'none') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" fill="${fill}" stroke="${stroke}"/>`;
export const line = (x1, y1, x2, y2, stroke, width = 1) =>
  `<path d="M${x1} ${y1}L${x2} ${y2}" fill="none" stroke="${stroke}" stroke-width="${width}"/>`;
export const anim = (body, delay = 0, type = 'appear') =>
  `<g class="${type}" style="--d:${Math.round(delay)}ms">${body}</g>`;
export const moved = (x, y, body) => `<g transform="translate(${x} ${y})">${body}</g>`;

const strokes = {
  branch: 'M6 5v14m1-6c7 0 10-2 10-8M3 2h6v5H3zM3 17h6v5H3zM14 2h6v5h-6z',
  repo: 'M5 3h14v18H6a2 2 0 0 1-2-2V6a3 3 0 0 1 3-3m-1 13h13M8 7h5',
  terminal: 'm4 6 6 6-6 6m8 0h8',
  stack: 'm12 2 9 5-9 5-9-5zM3 12l9 5 9-5M3 17l9 5 9-5',
  cert: 'M5 3h14v12H5zM8 15v7l4-3 4 3v-7m-8-5 3 2 5-5',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  school: 'm2 9 10-5 10 5-10 5zM6 12v5l6 3 6-3v-5m4-3v7',
  pin: 'M12 22s7-8 7-13a7 7 0 1 0-14 0c0 5 7 13 7 13zM10 7h4v4h-4z',
  arrow: 'M6 18 18 6M7 6h11v11',
  folder: 'M3 6h7l2 3h9v11H3z',
  amazonwebservices: 'M6 16a4 4 0 0 1-1-8 6 6 0 0 1 11-2 5 5 0 1 1 2 10zM6 19q6 4 12 0m-3 0 3-1v3',
  linkedin: 'M3 3h18v18H3zM7 10v7m0-10v.3m4 2.7v7m0-3.5c0-4 6-4 6 0V17',
  mail: 'M2 5h20v14H2zM3 6l9 7 9-7',
  web: 'M3 3h18v18H3zM3 8h18M6 5.5h2',
  calendar: 'M3 5h18v16H3zM3 10h18M7 2v6m10-6v6',
  bars: 'M3 21h19M5 17v-5h3v5zm6 0V7h3v10zm6 0V3h3v14z'
};

export function icon(key, x, y, size, color) {
  const path = bySlug.get(key);
  const body = path ? `<path fill="currentColor" d="${path}"/>` :
    `<path d="${strokes[key] ?? strokes.grid}" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"/>`;
  return `<g color="${color}" transform="translate(${x} ${y}) scale(${size / 24})">${body}</g>`;
}

export function wrap(value, limit) {
  const lines = [];
  let line = '';
  for (let word of value.split(/\s+/)) {
    if (line && line.length + word.length + 1 > limit) { lines.push(line); line = ''; }
    while (word.length > limit) { lines.push(word.slice(0, limit)); word = word.slice(limit); }
    line = line ? line + ' ' + word : word;
  }
  if (line) lines.push(line);
  return lines;
}

const animation = `
@media (prefers-reduced-motion:no-preference){
  .content{animation:content 12s ease-in-out infinite both}
  .appear,.pixel,.flip,.drop,.draw,.noise,.streak,.letter{
    animation:appear 12s ease-out var(--d,0ms) infinite both;
    transform-box:fill-box;transform-origin:center
  }
  .pixel,.letter{animation-name:pixel}
  .flip{animation-name:flip}
  .drop{animation-name:drop}
  .draw{animation-name:draw;transform-origin:top}
  .noise{animation-name:noise}
  .streak{animation-name:streak}
}
@keyframes content{0%,100%{opacity:0}2%,87%{opacity:1}96%{opacity:0}}
@keyframes appear{0%,1%{opacity:0}6%,85%{opacity:1}93%,100%{opacity:0}}
@keyframes pixel{0%,1%{opacity:0}5%,84%{opacity:1;filter:brightness(1)}18%,26%{filter:brightness(1)}21%{filter:brightness(1.45)}92%,100%{opacity:0}}
@keyframes flip{0%{opacity:0;transform:scaleX(.12)}6%,85%{opacity:1;transform:scaleX(1)}93%,100%{opacity:0;transform:scaleX(.95)}}
@keyframes drop{0%{opacity:0;transform:translateY(-12px)}5%,85%{opacity:1;transform:translateY(0)}93%,100%{opacity:0}}
@keyframes draw{0%{transform:scaleY(0);opacity:0}13%,85%{transform:scaleY(1);opacity:1}93%,100%{opacity:0}}
@keyframes noise{0%,2%{opacity:.8}14%,92%{opacity:.045}100%{opacity:.8}}
@keyframes streak{0%,11%{opacity:0}15%,85%{opacity:1}94%,100%{opacity:0}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
`;

export function canvas(width, height, colors, title, theme) {
  const chars = new Set();
  const c = colors;
  function text(x, y, value, size = 20, color = c.text, options = {}) {
    for (const ch of String(value)) chars.add(ch);
    const { anchor = 'start', bold = false, spacing = 0 } = options;
    return `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" text-anchor="${anchor}" font-weight="${bold ? 700 : 400}" letter-spacing="${spacing}">${escape(value)}</text>`;
  }
  function heading(label, symbol, note = '') {
    const badge = rect(32, 22, 38, 38, c.squares[0], 6) + icon(symbol, 41, 31, 20, c.accent);
    const ruleStart = 88 + label.length * 16.5 + 18;
    const end = width - 34 - (note ? note.length * 9.4 + 17 : 0);
    return badge + text(86, 50, label, 26, c.text, { bold: true }) +
      (end > ruleStart ? line(ruleStart, 41, end, 41, c.border) : '') +
      (note ? text(width - 33, 46, note, 15, c.secondary, { anchor: 'end' }) : '');
  }
  async function finish(body) {
    const letters = [...chars].sort().join('') || ' ';
    if (!fonts.has(letters)) {
      const bytes = await subsetFont(font, letters, { targetFormat: 'woff2', keepFeatures: [], preserveNameIds: [0, 13, 14] });
      fonts.set(letters, bytes.toString('base64'));
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-labelledby="title">
<title id="title">${escape(title)}</title>
<metadata>${escape(license.trim())}</metadata>
<style>@font-face{font-family:JB;src:url(data:font/woff2;base64,${fonts.get(letters)}) format('woff2');font-weight:400}text{font-family:JB,monospace}${animation}</style>
${rect(1, 1, width - 2, height - 2, c.card, 12, c.border)}
<g class="content">${body}</g>
</svg>\n`;
  }
  return { width, height, c, title, theme, text, heading, finish };
}
