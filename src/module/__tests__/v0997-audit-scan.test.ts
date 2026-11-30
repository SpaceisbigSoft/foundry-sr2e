/**
 * v0.99.7 (audit, SEC-B-7): Foundry's tooltip manager renders `data-tooltip` as HTML (cleaned of scripts, but tags and
 * links render), after the browser's parser has undone one level of escaping. So a value written into a
 * `data-tooltip` attribute of HTML text needs two escapes; the scanner now says so (helpers/html-scan.ts), and the
 * templates may only put pre-escaped `tip` values or literal-key translations there.
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { scanHtml, scanHbsTooltips } from './helpers/html-scan.ts';

const FIXTURES = 'src/module/__tests__/fixtures';

describe('v0.99.7 audit: data-tooltip needs two escapes', () => {
  test('in HTML text: once is a fix; twice, system text or a number is not; title and data-tooltip-text need one', () => {
    const rows = scanHtml(process.cwd(), { extra: [`${FIXTURES}/tooltip-escape.ts`], onlyExtra: true }).filter((r) => r.file === `${FIXTURES}/tooltip-escape.ts`);
    const fixFns = new Set(rows.filter((r) => r.verdict.startsWith('fix')).map((r) => r.fn));
    const src = fs.readFileSync(path.join(process.cwd(), FIXTURES, 'tooltip-escape.ts'), 'utf8');
    const fns = [...src.matchAll(/^export function (\w+)/gm)].map((m) => m[1]!);
    assert.deepEqual(fns.filter((f) => f.startsWith('f')).filter((f) => !fixFns.has(f)), [], 'escaped once, not reported');
    assert.deepEqual([...fixFns].filter((f) => f.startsWith('ok')), [], 'reported though safe');
    assert.ok(rows.filter((r) => r.verdict.includes('data-tooltip is rendered as HTML')).length >= 3);
  });

  test('in templates: only a pre-escaped `tip` or a literal-key translation goes into data-tooltip', () => {
    assert.deepEqual(scanHbsTooltips(process.cwd()).map((r) => `${r.file}:${r.line} {{${r.expr}}}`), [], 'escape the value with escHtml into a `tip` in the context, or use a literal sr2eT key');
  });

  test('the scanner of templates finds a value that was not escaped first', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sr2e-hbs-'));
    try {
      fs.writeFileSync(path.join(dir, 't.hbs'), '<a data-tooltip="{{actor.name}}">x</a>\n<b data-tooltip="{{sr2eT "SR2E.UI.x" name=actor.name}}">y</b>\n<i data-tooltip="{{row.tip}}"></i><i data-tooltip="{{sr2eT "SR2E.UI.y"}}"></i>');
      assert.deepEqual(scanHbsTooltips(dir).map((r) => `${r.line} ${r.expr}`), ['1 actor.name', '2 sr2eT "SR2E.UI.x" name=actor.name']);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });

  test('every `tip:` value the code builds for a template is escaped (the convention the template check rests on)', () => {
    const bad: string[] = [];
    const walk = (d: string): void => {
      for (const f of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, f.name);
        if (f.isDirectory()) { if (f.name !== '__tests__') walk(p); continue; }
        if (!f.name.endsWith('.ts')) continue;
        const lines = fs.readFileSync(p, 'utf8').split('\n');
        lines.forEach((l, i) => {
          for (const m of l.matchAll(/[{,]\s*tip:\s*([^,}]+)/g)) if (!/^(escHtml\(|(string|number|boolean|unknown|any)\b)/.test(m[1]!.trim())) bad.push(`${path.relative(process.cwd(), p)}:${i + 1} tip: ${m[1]!.trim().slice(0, 60)}`);
        });
      }
    };
    walk(path.join(process.cwd(), 'src', 'module'));
    assert.deepEqual(bad, []);
  });
});
