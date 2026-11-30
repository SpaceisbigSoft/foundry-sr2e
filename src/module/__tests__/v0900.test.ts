/**
 * v0.90.0: release polish: the author, the cover, the changelog, the minified build, GitHub's issue forms and the
 * release workflow, and the Undo heading's counted text.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const read = (...p: string[]) => readFileSync(join(ROOT, ...p), 'utf8');
const sys = JSON.parse(read('public', 'system.json'));

describe('v0.90.0 release polish', () => {
  test('the author, the cover and its credit', () => {
    assert.deepEqual(sys.authors.map((a: any) => [a.name, a.url]), [['Spaceisbig', 'https://github.com/SpaceisbigSoft']]);
    assert.equal(sys.background, 'systems/shadowrun2e_unified/media/cover.jpg');
    assert.ok(sys.media.some((m: any) => m.type === 'cover' && m.url === 'systems/shadowrun2e_unified/media/cover.jpg'));
    assert.ok(existsSync(join(ROOT, 'public', 'media', 'cover.jpg')) && existsSync(join(ROOT, 'docs', 'media', 'social.jpg')));
    // v0.90.1: the screenshots (the owner's, from the starter demo) ship with the system and show in the README.
    const shots = sys.media.filter((m: any) => m.type === 'screenshot');
    // 0.99.7: a third, setting up a campaign.
    assert.equal(shots.length, 3);
    for (const m of shots) {
      const file = m.url.replace('systems/shadowrun2e_unified/', '');
      assert.ok(existsSync(join(ROOT, 'public', file)) && !existsSync(join(ROOT, 'docs', file)) && m.caption, m.url);
      assert.ok(read('README.md').includes(`public/${file}`), `${file} in the README`);
    }
    // v0.99.7 (audit BLD-16): one copy of each picture: the cover and screenshots live only in public/media.
    assert.ok(!existsSync(join(ROOT, 'docs', 'media', 'cover.jpg')), 'the cover is stored once');
    const license = read('LICENSE.md');
    assert.match(license, /Copyright © 2026 Spaceisbig and the sr2e contributors\./);
    assert.match(license, /## Cover picture[\s\S]*Qwen-Image/);
    assert.match(read('README.md'), /!\[SR2e for Foundry VTT[^\]]*\]\(public\/media\/cover\.jpg\)/);
    assert.match(JSON.stringify(JSON.parse(read('public', 'lang', 'en.json')).SR2E.Guide.Topic.credits), /Qwen-Image/);
  });

  test('the changelog: every version newest first, nothing internal', () => {
    const log = read('CHANGELOG.md');
    const versions = [...log.matchAll(/^## v(\d+)\.(\d+)\.(\d+)/gm)].map((m) => [Number(m[1]), Number(m[2]), Number(m[3])]);
    assert.ok(versions.length >= 99);
    assert.deepEqual(versions[0], sys.version.split('.').map(Number), 'the newest entry is this version');
    for (let i = 1; i < versions.length; i++) {
      const [a, b] = [versions[i - 1]!, versions[i]!];
      assert.ok(a[0]! * 1e6 + a[1]! * 1e3 + a[2]! > b[0]! * 1e6 + b[1]! * 1e3 + b[2]!, `order at ${b.join('.')}`);
    }
    assert.ok(!/GM AI|ZZ Testplayer|\bZZ |spreadsheet|src\/module|\.test\.ts/.test(log));
  });

  test('the build is minified with names kept; the wrappers found by name in the stack are object methods', () => {
    const pkg = JSON.parse(read('package.json'));
    assert.match(pkg.scripts.build, /&& node scripts\/minify\.mjs$/);
    assert.ok(pkg.devDependencies.esbuild, 'esbuild is a declared dependency (scripts/minify.mjs imports it)');
    assert.match(read('scripts', 'minify.mjs'), /keepNames: true/);
    assert.match(read('src', 'module', 'applications', 'look.ts'), /const sr2eDialogWrap = \(\{\s*sr2eDialogWrap\(this: any/);
    assert.match(read('src', 'module', 'applications', 'interface.ts'), /const sr2eNoteWrap = \(\{ sr2eNoteWrap\(message: unknown/);
    // The built bundle, when there is one (the release workflow builds after the tests).
    const built = join(ROOT, 'public', 'index.mjs');
    if (existsSync(built)) {
      const js = readFileSync(built, 'utf8');
      assert.match(js, /sr2eDialogWrap\(/, 'the dialog wrapper keeps its method name');
      assert.match(js, /sr2eNoteWrap\(/, 'the notification wrapper keeps its method name');
      for (const cls of ['SR2CharacterSheet', 'SR2NpcSheet', 'SR2SafehouseSheet', 'SR2ItemSheet']) assert.ok(js.includes(`"${cls}"`), `${cls} keeps its name (Foundry keys sheets by it)`);
    }
  });

  test('GitHub: the issue forms and the release workflow', () => {
    const bug = read('.github', 'ISSUE_TEMPLATE', 'bug_report.yml');
    assert.match(bug, /Report a bug/);
    assert.match(read('.github', 'ISSUE_TEMPLATE', 'rules_question.yml'), /don't copy rulebook text/);
    const wf = read('.github', 'workflows', 'release.yml');
    // v0.99.7 (audit): the type-check and the tests run in ci.yml, which the release calls (Linux and Windows) first.
    for (const step of ['npm ci', 'npm run build', 'npm run packs']) assert.ok(wf.includes(`run: ${step}`), step);
    assert.match(wf, /uses: \.\/\.github\/workflows\/ci\.yml/);
    assert.match(wf, /releases\/latest\/download\/shadowrun2e_unified\.json/);
    assert.match(wf, /releases\/download\/' \+ process\.env\.RELEASE_TAG \+ '\/shadowrun2e_unified\.zip/);
    assert.match(wf, /test "v\$v" = "\$\{GITHUB_REF_NAME\}"/);
    // v0.99.4: the install addresses are in the repository's system.json too, so a local build keeps Foundry's Update
    // link; the download names this version's release.
    const sj = JSON.parse(read('public', 'system.json'));
    assert.equal(sj.manifest, 'https://github.com/SpaceisbigSoft/foundry-sr2e/releases/latest/download/shadowrun2e_unified.json');
    assert.equal(sj.download, `https://github.com/SpaceisbigSoft/foundry-sr2e/releases/download/v${sj.version}/shadowrun2e_unified.zip`);
    // v0.99.4: a push to main with a new version releases itself; an already released version does nothing.
    assert.match(wf, /branches: \[main\]/);
    assert.match(wf, /gh release view "\$tag"/);
    assert.match(wf, /tag_name: \$\{\{ needs\.decide\.outputs\.tag \}\}/);
  });

  test('the Undo heading is one counted text', () => {
    assert.ok(!read('public', 'templates', 'gm-panel.hbs').includes('(eq undo.total 1)'));
    const ui = JSON.parse(read('public', 'lang', 'en.json')).SR2E;
    assert.deepEqual(Object.keys(ui.App.Ui.stepsKept), ['one', 'other']);
    assert.equal(ui.UI.step, undefined);
  });
});
