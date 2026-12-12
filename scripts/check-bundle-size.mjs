#!/usr/bin/env node
// Presupuesto de tamaño (gzip, KB) por entry, CSS y remoteEntry. Falla si algo excede su presupuesto.
// `dist/` (librería ESM, preserveModules) y `dist-remote/` (Module Federation). Corre después de `build` y `build:remote`.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const budget = JSON.parse(readFileSync(resolve(root, 'bundle-budget.json'), 'utf8'));

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* walk(path);
    else yield path;
  }
}
const gzipKb = (buffer) => gzipSync(buffer).length / 1024;
const sum = (files) => files.reduce((total, file) => total + gzipKb(readFileSync(file)), 0);

const sizes = {};
const dist = resolve(root, 'dist');
if (existsSync(dist)) {
  const all = [...walk(dist)];
  const js = all.filter((f) => f.endsWith('.js'));
  sizes['dist/index.js (entry)'] = gzipKb(readFileSync(resolve(dist, 'index.js')));
  sizes['dist js (total, sin deps)'] = sum(js);
  const css = all.filter((f) => f.endsWith('.css'));
  if (css.length > 0) sizes['dist css (total)'] = sum(css);
}
const remote = resolve(root, 'dist-remote');
if (existsSync(remote)) {
  const all = [...walk(remote)];
  const entry = all.find((f) => f.endsWith('remoteEntry.js'));
  if (entry) sizes['dist-remote/remoteEntry.js'] = gzipKb(readFileSync(entry));
  sizes['dist-remote js (total)'] = sum(all.filter((f) => f.endsWith('.js')));
  const css = all.filter((f) => f.endsWith('.css'));
  if (css.length > 0) sizes['dist-remote css (total)'] = sum(css);
}

if (Object.keys(sizes).length === 0) {
  console.error(
    'FAIL no hay dist/ ni dist-remote/: corré `pnpm build` y `pnpm build:remote` antes.',
  );
  process.exit(1);
}

let failed = false;
for (const [entry, kb] of Object.entries(sizes)) {
  const limit = budget[entry];
  const ok = limit === undefined || kb <= limit;
  if (!ok) failed = true;
  console.log(
    `${ok ? 'OK  ' : 'FAIL'} ${entry}: ${kb.toFixed(1)} KB gzip (presupuesto ${limit ?? 'n/a'} KB)`,
  );
}
if (failed) process.exit(1);
