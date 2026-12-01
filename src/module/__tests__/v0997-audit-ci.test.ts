/**
 * v0.99.7 (audit): the release and CI workflows, the release notes, the build's chunks and the Quench batches'
 * loading. The workflow checks read the YAML as text (there is no runner here); the rest run the code.
 */
import { test, describe, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (...p: string[]) => readFileSync(join(ROOT, ...p), 'utf8');
const ci = read('.github', 'workflows', 'ci.yml');
const rel = read('.github', 'workflows', 'release.yml');

/** The jobs of a workflow, each with its own text (the lines under `  <name>:` up to the next job). */
function jobs(wf: string): Record<string, string> {
  const body = wf.slice(wf.indexOf('\njobs:\n') + 7);
  const out: Record<string, string> = {};
  for (const part of body.split(/\n(?=  [\w-]+:\n)/)) { const m = /^  ([\w-]+):\n/.exec(part); if (m) out[m[1]!] = part; }
  return out;
}

describe('v0.99.7 audit: the workflows (BLD-1, BLD-2, BLD-13, BLD-16)', () => {
  test('every action is pinned to a full commit with its version in a comment', () => {
    for (const [name, wf] of [['ci.yml', ci], ['release.yml', rel]] as const) {
      for (const m of wf.matchAll(/uses:\s*(\S+)(.*)/g)) {
        if (m[1]!.startsWith('./')) continue;
        assert.match(m[1]!, /^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/, `${name}: ${m[1]}`);
        assert.match(m[2]!, /# v\d+\.\d+\.\d+/, `${name}: ${m[1]} has its version`);
      }
    }
  });
  test('every checkout keeps no token, and npm ci runs no install script', () => {
    for (const wf of [ci, rel]) {
      const checkouts = [...wf.matchAll(/uses: actions\/checkout@\S+[^\n]*\n((?: {8}.*\n)*)/g)];
      assert.ok(checkouts.length > 0);
      for (const c of checkouts) assert.match(c[1]!, /persist-credentials: false/);
      for (const m of wf.matchAll(/run: (npm ci.*)/g)) assert.match(m[1]!, /--ignore-scripts/);
    }
  });
  test('least privilege: read at the top, write only in the job that publishes, which runs no npm and no checkout', () => {
    assert.match(rel, /\npermissions:\n  contents: read\n/);
    const j = jobs(rel);
    assert.deepEqual(Object.keys(j), ['decide', 'ci', 'build', 'publish']);
    for (const [name, text] of Object.entries(j)) assert.equal(/contents: write/.test(text), name === 'publish', name);
    assert.doesNotMatch(j.publish!, /npm |actions\/checkout/);
    assert.match(j.publish!, /softprops\/action-gh-release@/);
    assert.doesNotMatch(j.build!, /action-gh-release/);
  });
  test('the release waits for the full CI (Linux and Windows), and comes only from main', () => {
    const j = jobs(rel);
    assert.match(j.ci!, /uses: \.\/\.github\/workflows\/ci\.yml/);
    assert.match(j.build!, /needs: \[decide, ci\]/);
    assert.match(j.publish!, /needs: \[decide, build\]/);
    assert.match(ci, /\n  workflow_call:\n/);
    assert.match(ci, /os: \[ubuntu-latest, windows-latest\]/);
    // CI's concurrency group carries the workflow's name, so the release's call never cancels a push's own run.
    assert.match(ci, /group: ci-\$\{\{ github\.workflow \}\}-\$\{\{ github\.ref \}\}/);
    assert.match(j.decide!, /\[ "\$\{GITHUB_REF\}" != "refs\/heads\/main" \]/);
    assert.match(j.decide!, /git merge-base --is-ancestor "\$\{GITHUB_SHA\}" origin\/main/);
    // An already released version still does nothing.
    assert.match(j.decide!, /gh release view "\$tag"[\s\S]*go=no/);
  });
  test('the release checks package.json against system.json and needs the CHANGELOG section', () => {
    const d = jobs(rel).decide!;
    assert.match(d, /require\('\.\/package\.json'\)\.version/);
    assert.match(d, /node scripts\/release-notes\.mjs > \/dev\/null/);
  });
  test('the zip ships no source map, no line pointing at one, and no LevelDB LOCK or LOG', () => {
    const b = jobs(rel).build!;
    assert.match(b, /sed -i '\/\^\\\/\\\/# sourceMappingURL=\/d'/);
    assert.match(b, /-x '\*\.map' 'packs\/\*\/LOCK' 'packs\/\*\/LOG' 'packs\/\*\/LOG\.old'/);
  });
  test('CI runs on pushes to main and on pull requests (a branch with a pull request is not run twice)', () => {
    assert.match(ci, /^on:\n  push:\n    branches: \[main\]\n  pull_request:/m);
  });
  test('Dependabot watches npm and the pinned actions, grouped', () => {
    const dep = read('.github', 'dependabot.yml');
    assert.match(dep, /package-ecosystem: npm/);
    assert.match(dep, /package-ecosystem: github-actions/);
    assert.equal((dep.match(/open-pull-requests-limit: 2/g) ?? []).length, 2);
    assert.equal((dep.match(/groups:/g) ?? []).length, 2);
  });
  test('package.json pins Node to CI\'s major, and @types/node matches it', () => {
    const pkg = JSON.parse(read('package.json'));
    const major = /node-version: (\d+)/.exec(ci)![1]!;
    assert.match(pkg.engines.node, new RegExp(`^>=${major}\\.`));
    assert.match(pkg.devDependencies['@types/node'], new RegExp(`^\\^${major}\\.`));
    assert.match(pkg.devDependencies.handlebars, /^\^4\.7\.(1\d|[2-9]\d)/, 'handlebars 4.7.10 or later (advisories up to 4.7.9)');
  });
});

describe('v0.99.7 audit: the type-check scope (BLD-12)', () => {
  /** A tsconfig without its // comments. */
  const cfg = (f: string) => JSON.parse(read(f).replace(/^\s*\/\/.*$/gm, ''));
  test('the scripts are type-checked, and the shipped code is checked without Node\'s types', () => {
    const main = cfg('tsconfig.json');
    for (const inc of ['src/**/*', 'scripts/**/*.ts', 'scripts/**/*.mts', 'vite.config.ts']) assert.ok(main.include.includes(inc), inc);
    const browser = cfg('tsconfig.browser.json');
    assert.equal(browser.extends, './tsconfig.json');
    assert.deepEqual(browser.compilerOptions.types, []);
    assert.ok(browser.exclude.includes('src/**/__tests__/**') && browser.exclude.includes('src/art/**'));
    assert.equal(JSON.parse(read('package.json')).scripts.typecheck, 'tsc --noEmit -p tsconfig.json && tsc --noEmit -p tsconfig.browser.json');
  });
});

describe('v0.99.7 audit: no machine-specific paths in the tests or test plans (BLD-8)', () => {
  test('no test file and no TESTPLAN reads or names a path in the cloud workspace', () => {
    const home = '/home/' + 'claude';
    const hits: string[] = [];
    const walk = (d: string): void => {
      for (const f of readdirSync(d, { withFileTypes: true })) {
        const p = join(d, f.name);
        if (f.isDirectory()) { if (f.name !== 'node_modules') walk(p); } else if (/\.test\.ts$/.test(f.name) && readFileSync(p, 'utf8').includes(home)) hits.push(p);
      }
    };
    walk(join(ROOT, 'src'));
    for (const f of readdirSync(join(ROOT, 'docs'))) if (/^TESTPLAN.*\.md$/.test(f) && read('docs', f).includes(home)) hits.push(f);
    assert.deepEqual(hits, []);
  });
});

describe('v0.99.7 audit: the release notes need the version\'s CHANGELOG section (BLD-13)', () => {
  let dir = '';
  afterEach(() => { if (dir) rmSync(dir, { recursive: true, force: true }); dir = ''; });
  const run = (changelog: string, env: Record<string, string> = {}) => {
    dir = mkdtempSync(join(tmpdir(), 'sr2e-notes-'));
    mkdirSync(join(dir, 'public'));
    writeFileSync(join(dir, 'public', 'system.json'), JSON.stringify({ version: '1.2.3' }));
    writeFileSync(join(dir, 'CHANGELOG.md'), changelog);
    // GitHub's runners set GITHUB_REF_NAME (main on a push), which the script prefers to the version: keep the test's own
    // inputs only (v0.99.7: the release run failed on this test, which passed on the PC where the variable is unset)
    const base: NodeJS.ProcessEnv = { ...process.env };
    delete base.GITHUB_REF_NAME;
    delete base.RELEASE_TAG;
    delete base.RELEASE_NOTES_ALLOW_MISSING;
    return spawnSync(process.execPath, [join(ROOT, 'scripts', 'release-notes.mjs')], { cwd: dir, encoding: 'utf8', env: { ...base, GITHUB_REPOSITORY: 'owner/repo', ...env } });
  };
  test('with the section: the notes carry it', () => {
    const r = run('# Changelog\n\n## v1.2.3 — Things (1 Jan 2027)\n- **Fixed:** a thing.\n\n## v1.2.2 — Old\n- old\n');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /## What is new: v1\.2\.3 — Things/);
    assert.doesNotMatch(r.stdout, /v1\.2\.2/);
  });
  test('without it (or misspelt): the release fails', () => {
    const r = run('# Changelog\n\n## v1.2.2 — Old\n- old\n## v1.2.3\n');
    assert.equal(r.status, 1);
    assert.match(r.stderr, /no section "## v1\.2\.3 "/);
    assert.equal(r.stdout, '');
  });
  test('RELEASE_NOTES_ALLOW_MISSING=1 lets it through with the generic line', () => {
    const r = run('# Changelog\n', { RELEASE_NOTES_ALLOW_MISSING: '1' });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /See the \[CHANGELOG\]\(https:\/\/github\.com\/owner\/repo\/blob\/v1\.2\.3\/CHANGELOG\.md\)/);
  });
});

describe('v0.99.7 audit: the build (BLD-14, BLD-11)', () => {
  test('LevelDB\'s LOCK and LOG files and the build\'s chunks are not tracked', () => {
    const gi = read('.gitignore');
    for (const line of ['public/chunks/', 'public/packs/**/LOCK', 'public/packs/**/LOG', 'public/index.mjs.map']) assert.ok(gi.split('\n').includes(line), line);
  });
  test('minify keeps the map for local builds and minifies the chunks too', () => {
    const m = read('scripts', 'minify.mjs');
    assert.match(m, /sourcemap: true/);
    assert.match(m, /public\/chunks/);
    assert.match(m, /keepNames: true/);
  });
  test('Quench is loaded with a dynamic import, only when the module is active, into a chunk that imports nothing', () => {
    const sys = read('src', 'module', 'sr2e-system.ts');
    assert.doesNotMatch(sys, /^import .*quench\/sr2e-quench/m, 'no static import');
    assert.match(sys, /if \(game\.modules\?\.get\?\.\('quench'\)\?\.active\) \{\n\s*void import\("\.\.\/quench\/sr2e-quench\.ts"\)/);
    const q = read('src', 'quench', 'sr2e-quench.ts');
    // Only type imports: the chunk can never import index.mjs (a second copy of the system if the URLs differ).
    assert.deepEqual([...q.matchAll(/^import (?!type )/gm)].length, 0);
    assert.match(read('vite.config.ts'), /chunkFileNames: "chunks\/\[name\]\.mjs"/);
  });
});

describe('v0.99.7 audit: the Quench batches register whenever the chunk arrives (BLD-11)', () => {
  const g = globalThis as any;
  const saved = { game: g.game, Hooks: g.Hooks, quench: g.quench };
  afterEach(() => { g.game = saved.game; g.Hooks = saved.Hooks; g.quench = saved.quench; });
  const setup = (ready: boolean, quenchThere: boolean) => {
    const once: Record<string, (...a: any[]) => void> = {};
    const batches: string[] = [];
    g.Hooks = { once: (name: string, fn: (...a: any[]) => void) => { once[name] = fn; }, on: () => 0 };
    g.game = { ready, settings: { get: () => ({}), set: async () => {} } };
    const quench = { registerBatch: (key: string) => { batches.push(key); } };
    g.quench = quenchThere ? quench : undefined;
    return { once, batches, quench };
  };
  const deps = async () => ({ SYSTEM: (await import('../config/system.ts')).SYSTEM, pendingMigrations: (await import('../migrations.ts')).pendingMigrations });
  test('loaded before Quench exists: waits for quenchReady', async () => {
    const { registerQuenchBatches } = await import('../../quench/sr2e-quench.ts');
    const s = setup(false, false);
    registerQuenchBatches(await deps());
    assert.equal(s.batches.length, 0);
    assert.equal(typeof s.once.quenchReady, 'function');
    assert.equal(typeof s.once.ready, 'function');
    s.once.quenchReady!(s.quench);
    assert.ok(s.batches.includes('shadowrun2e_unified.api'));
    assert.equal(s.batches.length, 8);
  });
  test('review L1: loaded between setup and ready (quenchReady already fired, Quench there): registers at once', async () => {
    const { registerQuenchBatches } = await import('../../quench/sr2e-quench.ts');
    const s = setup(false, true);
    registerQuenchBatches(await deps());
    assert.equal(s.batches.length, 8);
    assert.equal(s.once.quenchReady, undefined, 'not waiting for a hook that has fired');
    assert.equal(typeof s.once.ready, 'function');
  });
  test('loaded after ready (quenchReady already fired): registers at once', async () => {
    const { registerQuenchBatches } = await import('../../quench/sr2e-quench.ts');
    const s = setup(true, true);
    registerQuenchBatches(await deps());
    assert.equal(s.batches.length, 8);
    assert.equal(s.once.quenchReady, undefined);
    assert.equal(s.once.ready, undefined);
  });
});

describe('v0.99.7 audit: waitFor (BLD-9)', () => {
  test('ends as soon as the condition holds', async () => {
    const { waitFor } = await import('./helpers/wait.ts');
    let n = 0;
    const t = setTimeout(() => { n = 1; }, 20);
    const start = Date.now();
    await waitFor(() => n === 1, 5000);
    clearTimeout(t);
    assert.equal(n, 1);
    assert.ok(Date.now() - start < 2000);
  });
  test('ends quietly at the timeout, and a throwing condition counts as not yet', async () => {
    const { waitFor } = await import('./helpers/wait.ts');
    const start = Date.now();
    await waitFor(() => { throw new Error('not yet'); }, 30);
    assert.ok(Date.now() - start >= 25);
  });
});
