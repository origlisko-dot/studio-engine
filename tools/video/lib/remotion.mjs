// The Remotion this tool was checked with (D-066, D-067): its licence (the Free License) and what it sends. Change it
// only after reading both again for the new version; package.json pins the same (test/studio.test.mjs).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const REMOTION = '4.0.550';
export const PACKAGES = ['remotion', '@remotion/bundler', '@remotion/cli', '@remotion/renderer'];

/** Stops the tool when the Remotion installed is not the one it was checked with (Remotion's Studio can update it). */
export function checkRemotion(root) {
  const other = PACKAGES.map((p) => {
    let v;
    try { v = JSON.parse(readFileSync(join(root, 'node_modules', ...p.split('/'), 'package.json'), 'utf8')).version; } catch { v = 'not installed'; }
    return v === REMOTION ? null : `${p} ${v}`;
  }).filter(Boolean);
  if (other.length) {
    throw new Error([
      `This tool was checked with Remotion ${REMOTION}, and here there is ${other.join(', ')}.`,
      'Another version may have other licence terms (Remotion 5 does), so it is not used before they are read.',
      'To go back: in tools/video run  git checkout package.json package-lock.json  and then  npm ci',
    ].join('\n'));
  }
}
