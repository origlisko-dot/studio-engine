// The browser that photographs the site and renders the videos (D-066): Chrome Headless Shell. In this order:
// --browser <path>, the environment variable FORM_VIDEO_BROWSER, or the newest copy that Playwright downloaded
// to this computer (`npx playwright-core install chromium-headless-shell`). The tool says which one it uses.
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/** The folder where Playwright keeps its browsers. */
export function playwrightCache(env = process.env, platform = process.platform) {
  if (env.PLAYWRIGHT_BROWSERS_PATH && env.PLAYWRIGHT_BROWSERS_PATH !== '0') return env.PLAYWRIGHT_BROWSERS_PATH;
  if (platform === 'win32') return join(env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'ms-playwright');
  if (platform === 'darwin') return join(homedir(), 'Library', 'Caches', 'ms-playwright');
  return join(env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'ms-playwright');
}

// Where the shell is inside Playwright's folder for it: Chrome for Testing's layout, and Playwright's own builds'.
const shellIn = (platform, arch) => ({
  win32: [['chrome-headless-shell-win64', 'chrome-headless-shell.exe'], ['chrome-win', 'headless_shell.exe']],
  linux: [[arch === 'arm64' ? 'chrome-headless-shell-linux-arm64' : 'chrome-headless-shell-linux64', 'chrome-headless-shell'], ['chrome-linux', 'headless_shell']],
  darwin: [[arch === 'arm64' ? 'chrome-headless-shell-mac-arm64' : 'chrome-headless-shell-mac-x64', 'chrome-headless-shell'], ['chrome-mac', 'headless_shell']],
}[platform] || []);

/**
 * @returns {{path:string, from:string}}  from: where it was found, for the tool to say
 */
export function findBrowser({ browser = '', env = process.env, platform = process.platform, arch = process.arch } = {}) {
  const given = browser || env.FORM_VIDEO_BROWSER || '';
  if (given) {
    if (!existsSync(given)) throw new Error(`No browser at ${given} (${browser ? '--browser' : 'FORM_VIDEO_BROWSER'}).`);
    return { path: given, from: browser ? '--browser' : 'FORM_VIDEO_BROWSER' };
  }
  const cache = playwrightCache(env, platform), subs = shellIn(platform, arch);
  let dirs = [];
  try { dirs = readdirSync(cache).filter((d) => /^chromium_headless_shell-\d+$/.test(d)); } catch { /* none downloaded */ }
  dirs.sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
  for (const d of dirs) {
    for (const sub of subs) {
      const path = join(cache, d, ...sub);
      if (existsSync(path)) return { path, from: `Playwright (${d})` };
    }
  }
  throw new Error([
    'No Chrome Headless Shell was found. Install one with:',
    '  npx playwright-core install chromium-headless-shell',
    'or give its path with --browser <path> (or FORM_VIDEO_BROWSER).',
  ].join('\n'));
}

/** Flags for photographing and rendering: WebGL through SwiftShader where there is no GPU, as the tests use. */
export const BROWSER_ARGS = ['--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
