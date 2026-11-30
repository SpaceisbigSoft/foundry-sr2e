// 0.99.7 (tours live check): a deleted attack card closes its open "Defend now?" question.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const src = readFileSync(fileURLToPath(new URL('../applications/chat.ts', import.meta.url)), 'utf8');

test('the prompt dialog is tagged with its card and deleting the card closes it', () => {
  assert.match(src, /setAttribute\?\.\('data-sr2e-prompt-for', String\(message\.id\)\)/);
  assert.match(src, /Hooks\.on\('deleteChatMessage', \(m: any\) => \{ chatLogVersion\+\+; if \(m\?\.id\) closePromptsFor\(m\.id\); \}\)/);
  assert.match(src, /if \(!\(game as any\)\.messages\?\.get\?\.\(message\.id\)\) break;/);
});

test('closePromptsFor closes only the apps whose element is tagged with that card', () => {
  const body = src.slice(src.indexOf('export function closePromptsFor'));
  assert.match(body, /getAttribute\?\.\('data-sr2e-prompt-for'\) === String\(messageId\)/);
  assert.match(body, /void app\.close\(\)/);
});
