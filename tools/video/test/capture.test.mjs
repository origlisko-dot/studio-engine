// The tour's photographs (D-066): how long a frame's photograph may take. The browser part is the end-to-end
// test's; this holds the one number a busy runner taught us (the merge of #31, 22 Dec 2026).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

test("a frame's photograph gets the 120 s the page's other waits get, not Playwright's default 30 s", async () => {
  const src = await readFile(join(ROOT, 'lib', 'capture.mjs'), 'utf8');
  const m = /page\.screenshot\(\{[^}]*\}\)/.exec(src);
  assert.ok(m, 'capture.mjs still photographs the page');
  assert.match(m[0], /timeout:\s*120000/, 'the photograph waits up to 120 s');
});
