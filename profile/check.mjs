import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { SaxesParser } from 'saxes';
import { at } from './io.mjs';

const readme = await readFile(at('README.md'), 'utf8');
const files = (await readdir(at('profile/cards'))).filter(f => f.endsWith('.svg')).sort();
const referenced = [...new Set(Array.from(readme.matchAll(/(?:src|srcset)="\.\/profile\/cards\/([^"]+)"/g), match => match[1]))].sort();
assert.deepEqual(files, referenced, 'README images and generated SVG files must match');
for (const name of files) {
  const source = await readFile(at('profile/cards', name), 'utf8');
  const xml = new SaxesParser({ xmlns: true, fileName: name });
  let root = true;
  xml.on('opentag', tag => {
    if (root) {
      assert.equal(tag.local, 'svg');
      assert.equal(tag.uri, 'http://www.w3.org/2000/svg');
      root = false;
    }
    assert(!['script', 'foreignObject', 'animate', 'animateTransform', 'set'].includes(tag.local), name);
    for (const attr of Object.values(tag.attributes)) {
      assert(!attr.local.startsWith('on'), name);
      if (attr.local === 'href' && tag.local === 'image') {
        assert(/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(attr.value), name);
      } else if (attr.local === 'href') assert(attr.value.startsWith('#'), name);
    }
  });
  xml.write(source).close();
  assert(source.includes("data:font/woff2;base64,") && source.includes('prefers-reduced-motion'), name);
  assert(!/url\((?!data:font\/woff2;base64,|#)/.test(source), 'External resource in ' + name);
  assert(!/\b(?:undefined|NaN)\b/.test(source), name);
}
for (const picture of readme.matchAll(/<picture>([\s\S]*?)<\/picture>/g)) {
  assert(picture[1].includes('prefers-color-scheme: dark') && picture[1].includes('prefers-color-scheme: light'));
  assert(/<img [^>]*alt="[^"]+"/.test(picture[1]));
}
console.log(`Validated ${files.length} standalone SVGs and their README references.`);
