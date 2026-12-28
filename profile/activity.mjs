import { anim, line, rect } from './svg.mjs';

const DAY = 86400000;
const dayNumber = date => Date.parse(date + 'T00:00:00Z') / DAY;
const dateLabel = date => new Date(date + 'T00:00:00Z').toLocaleDateString('en-US',
  { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const format = number => number.toLocaleString('en-US');

export function streaks(days, asOf) {
  let run = null, longest = null, latest = null;
  for (const day of days) {
    if (!day.contributionCount) { run = null; continue; }
    const consecutive = run && dayNumber(day.date) === dayNumber(run.end) + 1;
    run = { start: consecutive ? run.start : day.date, end: day.date, length: consecutive ? run.length + 1 : 1 };
    if (!longest || run.length >= longest.length) longest = run;
    latest = run;
  }
  // Today's unfinished UTC day leaves yesterday's streak open.
  const current = latest && dayNumber(asOf) - dayNumber(latest.end) <= 1 ? latest : null;
  return { current, longest };
}

export function languageShares(bytes) {
  const ranked = Object.entries(bytes).filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const total = ranked.reduce((n, [, size]) => n + size, 0);
  if (!total) return [];
  const rows = ranked.length <= 5 ? ranked : [...ranked.slice(0, 4),
    ['Other', ranked.slice(4).reduce((n, [, size]) => n + size, 0)]];
  const shares = rows.map(([name, size]) => {
    const exact = size / total * 100;
    return { name, percent: Math.floor(exact), remainder: exact % 1 };
  });
  const missing = 100 - shares.reduce((sum, lang) => sum + lang.percent, 0);
  [...shares].sort((a, b) => b.remainder - a.remainder).slice(0, missing)
    .forEach(lang => { lang.percent++; });
  return shares.filter(lang => lang.percent > 0);
}

export function stats(v, data) {
  const { c, text } = v;
  let body = v.heading('GitHub stats', 'bars');
  body += text(32, 88, 'Activity · ' + data.from + ' to ' + data.to, 16, c.secondary);
  const metrics = [['Commits', 'commits'], ['PRs', 'prs'], ['Issues', 'issues'], ['Stars', 'stars'], ['Repos', 'repos']];
  const max = Math.max(1, ...Object.values(data.stats));
  for (const [i, [label, key]] of metrics.entries()) {
    const value = data.stats[key], x = 76 + i * 119;
    const count = value ? Math.max(1, Math.round(9 * Math.log1p(value) / Math.log1p(max))) : 0;
    for (let n = 0; n < count; n++) {
      for (let j = 0; j < 4; j++) {
        body += anim(rect(x - 28 + j * 14, 245 - n * 14, 12, 12, c.squares[n === count - 1 ? 4 : 2 + i % 2], 1.5),
          (n * 4 + j) * 24 + i * 65, 'drop');
      }
    }
    body += text(x, 246 - count * 14, format(value), 21, c.text, { anchor: 'middle', bold: true });
    body += line(x - 37, 263, x + 37, 263, c.border, 2);
    body += text(x, 291, label, 18, c.secondary, { anchor: 'middle' });
  }
  body += line(32, 308, 598, 308, c.border);
  body += text(32, 335, 'Stars on owned public repos · as of ' + data.to, 15, c.secondary);
  body += text(32, 359, 'Repos = owned + recently contributed public repos', 15, c.secondary);
  return body;
}

export function languages(v, shares) {
  const { c, text } = v;
  let body = v.heading('Languages', 'grid');
  body += text(32, 88, 'Repository language sizes by bytes', 16, c.secondary);
  const palette = [c.squares[4], c.squares[3], c.squares[2], c.squares[1], c.secondary];
  let cell = 0;
  for (const [i, lang] of shares.entries()) {
    const color = palette[i];
    for (let j = 0; j < lang.percent; j++, cell++) {
      body += anim(rect(34 + cell % 10 * 19, 110 + Math.floor(cell / 10) * 19, 16, 16, color, 2), cell * 13, 'pixel');
    }
    const y = 137 + i * 34;
    body += rect(257, y - 12, 12, 12, color, 2);
    body += text(282, y, lang.name, Math.min(18, 218 / (.61 * lang.name.length)), c.text);
    body += text(594, y, lang.percent + '%', 19, c.text, { anchor: 'end', bold: true });
  }
  body += line(32, 308, 598, 308, c.border);
  body += text(32, 335, 'One square = 1% · rounded to whole squares', 15, c.secondary);
  body += text(32, 359, 'Owned + recently contributed public repos, incl. forks', 15, c.secondary);
  return body;
}

export function streak(v, data) {
  const { c, text } = v;
  const { days } = data;
  const { current, longest } = streaks(days, data.to);
  const start = days[0], end = days.at(-1);
  let body = v.heading('Contribution streak', 'calendar', 'UTC');
  const weekday0 = start.weekday;
  const cols = Math.floor((dayNumber(end.date) - dayNumber(start.date) + weekday0) / 7) + 1;
  const step = Math.min(15, 799 / cols), graphX = 71, graphY = 119;
  const levels = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];
  let previousMonth = '', lastMonthCol = -4;
  const total = days.reduce((sum, day) => sum + day.contributionCount, 0);
  for (const [index, day] of days.entries()) {
    const col = Math.floor((dayNumber(day.date) - dayNumber(start.date) + weekday0) / 7);
    const x = +(graphX + col * step).toFixed(2), y = graphY + day.weekday * 16;
    const month = day.date.slice(0, 7);
    if (month !== previousMonth && col >= lastMonthCol + 3 && col < cols - 1) {
      const label = new Date(day.date + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
      body += text(x, 101, label, 14, c.secondary);
      previousMonth = month;
      lastMonthCol = col;
    }
    const size = +(step - 2.6).toFixed(2);
    body += anim(rect(x, y, size, size, c.squares[levels.indexOf(day.contributionLevel)], 1.8), index / days.length * 900, 'pixel');
    if (longest && day.date >= longest.start && day.date <= longest.end) {
      const delay = (dayNumber(day.date) - dayNumber(longest.start)) / longest.length * 1650;
      body += anim(rect(x + 1, y + 1, size - 2, size - 2, 'none', 1.5, c.text), delay, 'streak');
    }
  }
  for (const [day, label] of [[1,'M'],[3,'W'],[5,'F']]) body += text(43, graphY + day * 16 + 11, label, 14, c.secondary);
  body += text(graphX, 264, dateLabel(start.date) + ' – ' + dateLabel(end.date), 16, c.secondary);
  body += rect(567, 251, 13, 13, c.squares[3], 2, c.text) + text(591, 263, 'Longest streak', 15, c.secondary);
  body += line(895, 83, 895, 281, c.border);
  body += text(929, 109, format(total), 32, c.accent, { bold: true }) + text(930, 136, 'total contributions', 17, c.secondary);
  for (const [i, [name, run]] of [['Current', current], ['Longest', longest]].entries()) {
    const y = 179 + i * 67;
    const count = run?.length ?? 0;
    body += text(930, y, `${name} · ${count} ${count === 1 ? 'day' : 'days'}`, 21, c.text, { bold: true });
    const range = run ? (run.start === run.end ? dateLabel(run.start) : run.start + ' – ' + run.end) : '—';
    body += text(930, y + 24, range, 16, c.secondary);
  }
  return body;
}
