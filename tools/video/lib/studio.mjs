// Remotion's Studio for a site's videos (D-067): the way the owner chose, on 21 Dec 2026, to watch the videos and
// render them. make.mjs photographs the site, then starts the Studio with every video as a composition, and keeps
// serving the photographs until the Studio is closed.
//
// No licence key, ever. The Studio saves its settings, a key among them, into a Remotion config file, and this tool
// has none (test/studio.test.mjs); none is passed; and web pages may not send it one (lib/guard.mjs). Its own Render
// renders on this computer and, with no key, sends nothing. Its "Client-side render" always reports to Remotion,
// so the person at the keyboard is told not to use it.
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** What the person at the keyboard is told while the Studio starts. */
export function studioNote(outDir) {
  return [
    "The videos open in Remotion's Studio, in your browser, in a minute or so (it is in English):",
    '  - On the left, the videos in a folder per style. Click one, then play (or the space bar) to watch it.',
    '  - To make its MP4: the R key (or "Render", on the right above the timeline), then the blue "Render video".',
    `    It is made on this computer, into ${outDir}`,
    '  - Use that Render only: not "Client-side render", which reports to Remotion. Do not enter a licence key,',
    '    do not let it update Remotion, and do not accept anything a website offers to install.',
    '  - Only this computer can open the Studio. To finish, close this window (or press Ctrl+C).',
  ].join('\n');
}

/**
 * The Studio's command line: the videos as its props; our browser for its renders; its Render dialog set to what
 * make.mjs renders (H.264 in yuv420p, BT.709, CRF 18, no sound, JPEG frames at 92); no "Ask AI"; and a Studio of
 * its own, not one already open for another site.
 */
export function studioArgs({ root, propsFile, browser, open = true }) {
  return [
    `--import=${pathToFileURL(join(root, 'lib', 'guard-preload.mjs')).href}`,
    join(root, 'node_modules', '@remotion', 'cli', 'remotion-cli.js'),
    'studio', join('src', 'index.jsx'), `--props=${propsFile}`, `--browser-executable=${browser}`,
    '--pixel-format=yuv420p', '--color-space=bt709', '--crf=18', '--muted', '--jpeg-quality=92',
    '--disable-ask-ai', '--force-new', ...(open ? [] : ['--no-open']),
  ];
}

/**
 * Start the Studio. `done` resolves when it is closed. Ctrl+C reaches it too, as it shares this console, and this
 * process waits for it to finish rather than stopping first.
 * @returns {{child: import('node:child_process').ChildProcess, done: Promise<{code:number|null, signal:string|null}>}}
 */
export function runStudio({ root, propsFile, browser, open = true }) {
  const child = spawn(process.execPath, studioArgs({ root, propsFile, browser, open }), { cwd: root, stdio: 'inherit' });
  const wait = () => {};
  process.on('SIGINT', wait);
  const done = new Promise((ok, fail) => {
    child.on('error', fail);
    child.on('exit', (code, signal) => ok({ code, signal }));
  }).finally(() => process.off('SIGINT', wait));
  return { child, done };
}
