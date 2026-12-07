import { build } from 'esbuild';
import { cp, readFile, rm, writeFile } from 'node:fs/promises';

const { version } = JSON.parse(await readFile('package.json', 'utf8'));

for (const browser of ['chrome', 'firefox']) {
  const out = `dist/${browser}`;
  await rm(out, { recursive: true, force: true });
  await build({ entryPoints: ['src/content.ts'], bundle: true, outdir: out, loader: { '.css': 'text' } });
  const manifest = JSON.parse(await readFile(`manifests/${browser}.json`, 'utf8'));
  await writeFile(`${out}/manifest.json`, JSON.stringify({ ...manifest, version }, null, 2));
  await cp('_locales', `${out}/_locales`, { recursive: true });
}
