import { icons as devicon } from '@iconify-json/devicon';
import { icons as svgLogos } from '@iconify-json/logos';
import { icon } from './svg.mjs';

const deviconNames = { argo: 'argocd', gnubash: 'bash' };
const svgLogosNames = { amazonwebservices: 'aws', argo: 'argo-icon', gnubash: 'bash-icon',
  githubactions: 'github-actions', apachekafka: 'kafka-icon' };

export function stackLogo(key, x, y, width, height, index) {
  for (const [collection, name] of [[devicon, deviconNames[key] ?? key], [svgLogos, svgLogosNames[key] ?? key]]) {
    const asset = collection.icons[name];
    if (!asset || /<image\b/i.test(asset.body)) continue;
    const box = [asset.left ?? 0, asset.top ?? 0, asset.width ?? collection.width ?? 16,
      asset.height ?? collection.height ?? 16].join(' ');
    // Scope paint servers and clips to the tile, including repeated technologies.
    const prefix = 'tech-' + index + '-';
    const body = asset.body.replaceAll('xlink:href=', 'href=')
      .replace(/\bid="([^"]+)"/g, 'id="' + prefix + '$1"')
      .replace(/url\(#([^)]+)\)/g, 'url(#' + prefix + '$1)')
      .replace(/href="#([^"]+)"/g, 'href="#' + prefix + '$1"');
    return `<svg x="${x}" y="${y}" width="${width}" height="${height}" viewBox="${box}" preserveAspectRatio="xMidYMid meet" shape-rendering="geometricPrecision">${body}</svg>`;
  }
  const side = Math.min(width, height);
  return icon(key, x + (width - side) / 2, y + (height - side) / 2, side, '#192C46');
}
