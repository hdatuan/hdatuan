import { createHash } from 'node:crypto';
import { anim, icon, line, moved, rect, wrap } from './svg.mjs';
import { mosaic } from './mosaic.mjs';

// Five bits describe each row of a glyph, most significant column first.
const alphabet = {
  A:[14,17,17,31,17,17,17], B:[30,17,17,30,17,17,30], C:[15,16,16,16,16,16,15],
  D:[30,17,17,17,17,17,30], E:[31,16,16,30,16,16,31], F:[31,16,16,30,16,16,16],
  G:[15,16,16,23,17,17,15], H:[17,17,17,31,17,17,17], I:[31,4,4,4,4,4,31],
  J:[7,2,2,2,2,18,12], K:[17,18,20,24,20,18,17], L:[16,16,16,16,16,16,31],
  M:[17,27,21,21,17,17,17], N:[17,25,25,21,19,19,17], O:[14,17,17,17,17,17,14],
  P:[30,17,17,30,16,16,16], Q:[14,17,17,17,21,18,13], R:[30,17,17,30,20,18,17],
  S:[15,16,16,14,1,1,30], T:[31,4,4,4,4,4,4], U:[17,17,17,17,17,17,14],
  V:[17,17,17,17,17,10,4], W:[17,17,17,21,21,21,10], X:[17,17,10,4,10,17,17],
  Y:[17,17,10,4,4,4,4], Z:[31,1,2,4,8,16,31], ' ':[0,0,0,0,0,0,0]
};

function pixelName(name, c) {
  const glyphs = [...name.toUpperCase()].map(char => alphabet[char]);
  if (glyphs.some(glyph => !glyph)) return null;
  const cols = glyphs.length * 6 - 1;
  const size = Math.min(20, 835 / cols);
  let noise = '';
  let letters = '';
  for (let col = 0; col < cols; col++) {
    let pixels = '';
    for (let row = 0; row < 7; row++) {
      const seed = ((col + 17) * (row + 31) * 2654435761) >>> 0;
      const x = +(col * size).toFixed(2);
      const y = +(row * size).toFixed(2);
      noise += rect(x, y, size * .82, size * .82, c.squares[1 + ((seed >>> 23) % 4)], 2);
      if (col % 6 < 5 && (glyphs[Math.floor(col / 6)][row] & (16 >> (col % 6)))) {
        const fill = row > 4 ? c.squares[3] : c.accent;
        pixels += rect(x, y, size * .82, size * .82, fill, 2);
      }
    }
    if (pixels) letters += anim(pixels, 160 + col / cols * 1240, 'letter');
  }
  return `<g opacity=".045" class="noise">${noise}</g>` + letters;
}

function corners(x, y, w, h, color) {
  return `<path d="M${x} ${y + 12}v-12h12 M${x+w-12} ${y}h12v12 M${x+w} ${y+h-12}v12h-12 M${x+12} ${y+h}h-12v-12" fill="none" stroke="${color}" stroke-width="2"/>`;
}

export function header(v, config, avatar) {
  const { c, text } = v;
  let body = rect(27, 18, 33, 32, c.accent, 5) + icon('terminal', 33, 24, 21, c.card);
  body += text(76, 41, config.username + ' / README.md', 18, c.text);
  body += icon('branch', 1158, 24, 19, c.secondary) + text(1189, 41, 'main', 18, c.secondary);
  body += line(1, 67, 1279, 67, c.border);
  body += rect(43, 92, 292, 294, c.card, 4) + corners(43, 92, 292, 294, c.squares[2]);
  const step = 6.9;
  let background = '';
  for (let i = 0; i < 1600; i++) {
    background += rect(+(52 + i % 40 * step).toFixed(1), +(101 + Math.floor(i / 40) * step).toFixed(1),
      5.6, 5.6, c.squares[0], .8);
  }
  body += background + mosaic(avatar, 52, 101, 276, c.ink);
  body += line(360, 99, 360, 382, c.border);
  body += moved(394, 106, pixelName(config.name, c) ?? text(0, 115, config.name, 90, c.accent, { bold: true }));
  body += anim(text(394, 294, [config.roleLabel, config.role].filter(Boolean).join(' '), 26, c.text, { bold: true }), 390);
  body += anim(icon('school', 395, 324, 24, c.secondary) + text(433, 345, config.university, 20, c.secondary), 550);
  body += anim(icon('pin', 395, 361, 22, c.secondary) + text(433, 379, config.location, 20, c.secondary), 710);
  return body;
}

export const logRows = about => about.map(entry => ({ ...entry, lines: wrap(entry.message, 79) }));
export const logHeight = rows => 131 + rows.reduce((height, row) => height + 48 + (row.lines.length - 1) * 25, 0);
export function about(v, rows) {
  const { c, text } = v;
  let body = v.heading('About', 'branch', '$ git log --graph');
  let y = 128;
  const last = v.height - 51 - (rows.at(-1).lines.length - 1) * 25;
  body += anim(line(45, y, 45, last, c.squares[2], 3), 120, 'draw');
  body += anim(text(184, 93, '(HEAD -> main)', 15, c.accent), 110);
  for (const [i, row] of rows.entries()) {
    const hash = createHash('sha1').update(row.message).digest('hex').slice(0, 7);
    let entry = rect(39, y - 6, 12, 12, i ? c.card : c.accent, 2, c.accent);
    entry += text(69, y + 6, hash, 19, c.accent);
    row.lines.forEach((label, j) => { entry += text(184, y + 6 + j * 25, label, 19, c.text); });
    entry += text(1241, y + 6, row.date, 18, c.secondary, { anchor: 'end' });
    body += anim(entry, 165 + i / rows.length * 1100);
    y += 48 + (row.lines.length - 1) * 25;
  }
  return body;
}

export function stack(v, entries) {
  const { c, text } = v;
  let body = v.heading('Stack', 'stack');
  const size = 139;
  for (const [i, tech] of entries.entries()) {
    const x = 35 + i % 8 * 153;
    const y = 81 + Math.floor(i / 8) * 153;
    let tile = rect(x, y, size, size, c.card, 7, c.border);
    tile += rect(x + 1, y + 1, size - 2, 4, c.squares[0], 1);
    tile += icon(tech.icon, x + 46, y + 24, 47, i % 3 === 1 ? c.text : c.accent);
    tile += text(x + size / 2, y + 110, tech.name, Math.min(19, 130 / (.60 * tech.name.length)),
      c.text, { anchor: 'middle', bold: true });
    body += anim(tile, i / entries.length * 1450, 'flip');
  }
  return body;
}

export function certificate(v, cert, pixels) {
  const { c, text } = v;
  let body = corners(26, 24, 358, 196, c.border);
  body += mosaic(pixels, 104, 20, 202, c.ink);
  if (cert.url) body += icon('arrow', 355, 31, 18, c.secondary);
  body += line(26, 239, 384, 239, c.border);
  const aws = cert.name.startsWith('AWS Certified ');
  const name = (aws ? cert.name.slice(14) : cert.name).replace(' – ' + cert.level, '');
  if (aws) body += text(26, 269, 'AWS Certified', 17, c.secondary);
  for (const [i, row] of wrap(name, 25).entries()) {
    body += text(26, 301 + 25 * i, row, 23, c.text, { bold: true });
  }
  const base = v.height - 30;
  body += rect(26, base - 18, 90, 26, c.squares[0], 4);
  body += text(71, base + 1, cert.exam, 16, c.accent, { anchor: 'middle', bold: true });
  body += text(128, base + 1, cert.level, 17, c.secondary);
  return body;
}

function tagsFor(tags, available) {
  let row = 0, x = 0;
  return tags.map(label => {
    const width = label.length * 10.3 + 24;
    if (x && x + width > available) { row++; x = 0; }
    const item = { label, x, y: row * 37, width };
    x += width + 9;
    return item;
  });
}

export function projectLayout(project, width, language) {
  const wide = width > 630;
  const name = wrap(project.name, wide ? 45 : 29);
  const description = wrap(project.description, wide ? 72 : 48);
  const languageSpace = language ? language.length * 10.8 + 40 : 0;
  const tags = tagsFor(project.tags, width - 66 - Math.max(wide ? 334 : 0, languageSpace));
  const tagsY = 128 + (name.length - 1) * 32 + description.length * 27;
  return { wide, name, description, tags, tagsY, height: tagsY + (tags.at(-1)?.y ?? 0) + 65 };
}

// A small topology diagram represents the two scaling layers of the featured EKS project.
function projectDiagram(c) {
  let result = '';
  const columns = [[64], [35, 93], [18, 49, 79, 110]];
  for (const [level, rows] of columns.entries()) {
    const x = level * 81;
    for (const [i, y] of rows.entries()) {
      if (level) {
        const previous = columns[level - 1][Math.floor(i / 2)];
        result += `<path d="M${x - 81} ${previous}h41V${y}H${x}" fill="none" stroke="${c.squares[2]}" stroke-width="2"/>`;
      }
      const side = level === 2 ? 11 : level === 1 ? 17 : 23;
      result += anim(rect(x - side / 2, y - side / 2, side, side, c.squares[level === 0 ? 4 : 3], 2), level * 200 + i * 90);
    }
  }
  return result;
}

export function project(v, entry, layout, language) {
  const { c, text, width } = v;
  const flag = { completed: 'Completed', 'in-development': 'In development' }[entry.status] ?? entry.status;
  const owner = new URL(entry.url).pathname.split('/')[1];
  let body = icon('repo', 31, 25, 24, c.accent) +
    text(69, 44, [owner, entry.featured ? 'Featured' : null, flag].filter(Boolean).join(' / '), 17, c.secondary);
  body += icon('arrow', width - 59, 26, 25, c.accent);
  layout.name.forEach((label, i) => { body += text(32, 94 + i * 32, label, 30, c.text, { bold: true }); });
  const descY = 136 + (layout.name.length - 1) * 32;
  layout.description.forEach((label, i) => { body += text(33, descY + 27 * i, label, 19, c.secondary); });
  for (const tag of layout.tags) {
    const x = 33 + tag.x, y = layout.tagsY + 17 + tag.y;
    body += rect(x, y, tag.width, 29, c.squares[0], 4) + text(x + 12, y + 20, tag.label, 16, c.text);
  }
  if (language) {
    const x = width - 34 - language.length * 10.8;
    body += rect(x - 19, v.height - 36, 10, 10, c.accent, 5) + text(x, v.height - 26, language, 18, c.secondary);
  }
  if (layout.wide) body += moved(990, (v.height - 128) / 2, projectDiagram(c));
  return body;
}

export function button(v, link) {
  const { c, text } = v;
  return anim(rect(22, 18, 46, 46, c.squares[0], 6) + icon(link.icon, 32, 28, 26, c.accent), 100, 'flip') +
    text(87, 49, link.name, 23, c.text, { bold: true }) + icon('arrow', 365, 31, 20, c.secondary);
}

export function footer(v) {
  const { c, text } = v;
  let body = icon('terminal', 33, 29, 24, c.accent) + text(72, 49, 'git push origin main', 19, c.text);
  for (let i = 0; i < 31; i++) body += anim(rect(362 + i * 17, 34, 13, 13, c.squares[1 + Math.min(3, Math.floor(i / 8))], 2), i * 40, 'drop');
  body += anim(text(1244, 49, 'Everything up-to-date', 19, c.secondary, { anchor: 'end' }), 1500);
  return body;
}
