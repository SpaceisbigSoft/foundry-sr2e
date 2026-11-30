/**
 * v0.90.0: the last build step (npm run build): minifies public/index.mjs in place, whitespace included, with a
 * source map that still points at the TypeScript sources. Vite's library build keeps whitespace in ES output, so the
 * bundle is passed once more through esbuild (which follows the input map). keepNames: Foundry keys registered sheets
 * by their class name ("sr2e.SR2CharacterSheet"); renamed classes would lose every player's sheet choice.
 * v0.99.7 (audit): the chunks in public/chunks/ (code loaded with a dynamic import: the Quench batches) are minified
 * the same way. The maps are for local builds (devtools finds them through the sourceMappingURL line); the release
 * leaves them out of the zip and strips that line from the shipped copies (release.yml), so nothing points at a
 * missing file.
 */
import { build } from 'esbuild';
import { existsSync, readdirSync, statSync } from 'node:fs';

const files = ['public/index.mjs'];
if (existsSync('public/chunks')) for (const f of readdirSync('public/chunks')) if (f.endsWith('.mjs')) files.push(`public/chunks/${f}`);
for (const file of files) {
  const before = statSync(file).size;
  await build({
    entryPoints: [file], outfile: file, allowOverwrite: true,
    bundle: false, format: 'esm', target: 'es2022', minify: true, keepNames: true, sourcemap: true, legalComments: 'none', logLevel: 'warning',
  });
  console.log(`${file.replace('public/', '')} ${(before / 1024).toFixed(0)} KB → ${(statSync(file).size / 1024).toFixed(0)} KB`);
}
