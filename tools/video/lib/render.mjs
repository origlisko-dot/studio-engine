// Rendering with Remotion (D-066), on this computer. No licence key is set anywhere: with none, Remotion's renderer
// sends nothing (its telemetry page, read on 21 Dec 2026). renderMediaOnWeb() is never used: it always sends.
// H.264 in yuv420p with BT.709 colour, the format phones play most widely, and no sound track.
import { bundle } from '@remotion/bundler';
import { openBrowser, renderMedia, renderStill, selectComposition } from '@remotion/renderer';
import { join } from 'node:path';

/** Bundle the compositions (src/) once for every video of a run. Returns where Remotion serves them from. */
export const bundleVideos = (root, onProgress = () => {}) => bundle({ entryPoint: join(root, 'src', 'index.jsx'), onProgress, enableCaching: true });

/** One browser for every render of a run; otherwise each render starts its own. Close it with `.close({silent: true})`. */
export const openRenderer = (browserExecutable) => openBrowser('chrome', { browserExecutable, chromeMode: 'headless-shell', logLevel: 'error' });

/** A video's composition (named by its props, src/index.jsx), with its size and length worked out from them. */
export const composition = (serveUrl, props, browserExecutable, renderer) =>
  selectComposition({ serveUrl, id: props.id || 'Promo', inputProps: props, browserExecutable, puppeteerInstance: renderer, logLevel: 'error' });

/** Render one MP4. `scale` < 1 makes a smaller draft; `concurrency` how many frames at once. */
export async function renderVideo({ serveUrl, comp, props, out, browserExecutable, renderer, concurrency = null, scale = 1, onProgress = () => {} }) {
  await renderMedia({
    composition: comp, serveUrl, inputProps: props, outputLocation: out, browserExecutable, puppeteerInstance: renderer, codec: 'h264',
    pixelFormat: 'yuv420p', colorSpace: 'bt709', crf: 18, imageFormat: 'jpeg', jpegQuality: 92, muted: true,
    concurrency, scale, overwrite: true, logLevel: 'error', onProgress: ({ progress }) => onProgress(progress),
  });
}

/** One frame as a PNG, for a cover or a quick look. */
export async function renderCover({ serveUrl, comp, props, out, frame, browserExecutable, renderer, scale = 1 }) {
  await renderStill({ composition: comp, serveUrl, inputProps: props, output: out, frame, browserExecutable, puppeteerInstance: renderer, imageFormat: 'png', scale, overwrite: true, logLevel: 'error' });
}
