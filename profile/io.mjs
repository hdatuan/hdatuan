import { readFile, writeFile, mkdir, rename, rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const at = (...parts) => resolve(root, ...parts);
export const readJson = async path => JSON.parse(await readFile(at(path), 'utf8'));
export async function optionalJson(path) {
  try { return await readJson(path); }
  catch (error) { if (error.code !== 'ENOENT') throw error; return null; }
}

export async function save(path, contents) {
  const target = at(path);
  await mkdir(dirname(target), { recursive: true });
  const temporary = target + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(temporary, contents);
    await rename(temporary, target);
  } finally {
    await rm(temporary, { force: true });
  }
}

export const json = value => JSON.stringify(value, null, 2) + '\n';
export function projectKey(project) {
  const url = new URL(project.url);
  if (url.hostname !== 'github.com' || !/^\/[\w.-]+\/[\w.-]+\/?$/.test(url.pathname))
    throw new Error('Expected a GitHub repository URL for ' + project.name);
  return url.pathname.replace(/^\/|\/$/g, '').toLowerCase();
}
