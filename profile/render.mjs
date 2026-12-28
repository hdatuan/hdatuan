import { readdir, rm } from 'node:fs/promises';
import { at, readJson, optionalJson, projectKey, save } from './io.mjs';
import { canvas, escape, anim } from './svg.mjs';
import { sample } from './mosaic.mjs';
import * as cards from './cards.mjs';
import { languageShares, languages, stats, streak } from './activity.mjs';

const cfg = await readJson('profile/config.json');
const snapshot = await optionalJson('profile/data/github.json');
const data = snapshot?.username === cfg.username ? snapshot : null;
const savedLanguages = await optionalJson('profile/assets/project-languages.json') ?? {};
const generated = new Map();
const rows = [];
const slug = name => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function card(id, width, height, alt, draw, url = null) {
  if (!id || generated.has(id)) throw new Error('Cards need distinct identifiers: ' + id);
  if (url && !['https:', 'mailto:'].includes(new URL(url).protocol)) throw new Error('Invalid link: ' + url);
  const result = { id, width, height, alt, draw, url };
  generated.set(id, result);
  return result;
}
function row(items, columns = 1) {
  for (let i = 0; i < items.length; i += columns) {
    rows.push({ items: items.slice(i, i + columns), width: { 1: 100, 2: 49, 3: 32 }[columns] });
  }
}
function heading(id, label, symbol, note) {
  row([card(id, 1280, 82, label, view => anim(view.heading(label, symbol, note)))]);
}

const avatar = await sample(cfg.avatar.file, 40, cfg.avatar.crop);
row([card('header', 1280, 420, [cfg.name, cfg.roleLabel + ' ' + cfg.role, cfg.university, cfg.location].join(' · '),
  view => cards.header(view, cfg, avatar))]);

if (cfg.about.length) {
  const entries = cards.logRows(cfg.about);
  row([card('about', 1280, cards.logHeight(entries), 'About · ' + cfg.about.map(e => e.message + ' (' + e.date + ')').join(' · '),
    view => cards.about(view, entries))]);
}
if (cfg.stack.length) row([card('stack', 1280, 98 + Math.ceil(cfg.stack.length / 8) * 153,
  'Stack · ' + cfg.stack.map(s => s.name).join(', '), view => cards.stack(view, cfg.stack))]);

if (cfg.certifications.length) {
  heading('certifications', 'Certifications', 'cert');
  const credentials = [];
  for (const cert of cfg.certifications) {
    const pixels = await sample(cert.image, 144);
    const alt = [cert.name, cert.exam, cert.level].join(' · ');
    const name = cert.name.replace(/^AWS Certified /, '').replace(' – ' + cert.level, '');
    const height = 370 + Math.max(0, Math.ceil(name.length / 23) - 1) * 25;
    credentials.push(card('cert-' + slug(cert.exam), 410, height, alt, view => cards.certificate(view, cert, pixels), cert.url));
  }
  row(credentials, 3);
}

if (cfg.projects.length) {
  heading('projects', 'Projects', 'folder');
  const width = cfg.projects.length === 1 ? 1280 : 630;
  const projects = cfg.projects.map(project => {
    const key = projectKey(project);
    const language = (data?.projectLanguages ?? savedLanguages)[key];
    const layout = cards.projectLayout(project, width, language);
    const alt = [project.name, project.description, language, ...project.tags, project.status].filter(Boolean).join(' · ');
    return card('project-' + slug(key), width, layout.height, alt,
      view => cards.project(view, project, layout, language), project.url);
  });
  row(projects, cfg.projects.length === 1 ? 1 : 2);
}

if (data) {
  const shares = languageShares(data.languages);
  const labels = Object.entries(data.stats).map(([name, value]) => value + ' ' + name).join(', ');
  const activity = [card('stats', 630, 380, `GitHub stats, ${data.from} to ${data.to} · ${labels}`, view => stats(view, data))];
  if (shares.length) activity.push(card('languages', 630, 380,
    'Repository language sizes · ' + shares.map(s => s.name + ' ' + s.percent + '%').join(', '), view => languages(view, shares)));
  row(activity, 2);
  row([card('streak', 1280, 306, 'Contribution calendar and streaks · ' + data.from + ' to ' + data.to, view => streak(view, data))]);
}

const links = cfg.links.filter(link => link.url);
row(links.map(link => card('link-' + slug(link.name), 410, 82, link.name, view => cards.button(view, link), link.url)), 3);
row([card('footer', 1280, 82, 'git push origin main · Everything up-to-date', cards.footer)]);

const files = new Map();
for (const item of generated.values()) {
  for (const [theme, colors] of Object.entries(cfg.colors)) {
    const view = canvas(item.width, item.height, colors, item.alt, theme);
    const svg = await view.finish(item.draw(view));
    files.set(`${item.id}-${theme}.svg`, svg);
  }
}

function picture(item, width) {
  const base = './profile/cards/' + item.id;
  const inner = `<picture>
  <source media="(prefers-color-scheme: dark)" srcset="${base}-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="${base}-light.svg">
  <img src="${base}-light.svg" alt="${escape(item.alt)}" width="${width}%">
</picture>`;
  return item.url ? `<a href="${escape(item.url)}">${inner}</a>` : inner;
}

const readme = '<!-- Generated by profile/render.mjs. Edit profile/config.json. -->\n\n' +
  rows.map(({ items, width }) => `<p align="center">\n${items.map(item => picture(item, width)).join('\n')}\n</p>`).join('\n\n') + '\n';
for (const [name, svg] of files) await save('profile/cards/' + name, svg);
await save('README.md', readme);
for (const name of await readdir(at('profile/cards'))) {
  if (/^[a-z0-9-]+-(light|dark)\.svg$/.test(name) && !files.has(name)) await rm(at('profile/cards', name));
}
console.log(`Rendered ${files.size} SVGs and README.md.${data ? '' : ' No statistics snapshot; activity cards omitted.'}`);
