// Rendering with Remotion (D-066), on this computer. No licence key is set anywhere: with none, Remotion's renderer
// sends nothing (its telemetry page, read on 21 Dec 2026). renderMediaOnWeb() is never used: it always sends.
// H.264 in yuv420p with BT.709 colour, the format phones play most widely, and no sound track.
import { bundle } from '@remotion/bundler';
import { openBrowser, renderFrames, renderMedia, renderStill, selectComposition } from '@remotion/renderer';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ANIM, animatedWebp, lighterGif, toWebp } from './anim.mjs';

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

// Moving pictures hold the backdrop still: what does not move costs almost nothing in a GIF or a WebP.
const calm = ({ comp, props }) => ({ composition: { ...comp, props: { ...comp.props, calm: true } }, inputProps: { ...props, calm: true } });

/** A GIF that loops for ever, at half the frame rate (D-072). */
export async function renderGif({ serveUrl, comp, props, out, browserExecutable, renderer, concurrency = null, scale = 1, onProgress = () => {} }) {
  await renderMedia({
    ...calm({ comp, props }), serveUrl, outputLocation: out, browserExecutable, puppeteerInstance: renderer, codec: 'gif', ffmpegOverride: lighterGif,
    everyNthFrame: ANIM.every, numberOfGifLoops: null, imageFormat: 'jpeg', jpegQuality: 90, muted: true,
    concurrency, scale, overwrite: true, logLevel: 'error', onProgress: ({ progress }) => onProgress(progress),
  });
}

/** An animated WebP: Remotion draws the frames, `page` (a Playwright page) encodes them, anim.mjs joins them. */
export async function renderWebp({ serveUrl, comp, props, out, browserExecutable, renderer, page, concurrency = null, scale = 1, onProgress = () => {} }) {
  const shots = [];
  await renderFrames({
    ...calm({ comp, props }), serveUrl, outputDir: null, imageFormat: 'jpeg', jpegQuality: 92, everyNthFrame: ANIM.every,
    browserExecutable, puppeteerInstance: renderer, concurrency, scale, muted: true, logLevel: 'error', onStart: () => {},
    onFrameUpdate: (n) => onProgress((0.8 * n * ANIM.every) / comp.durationInFrames),
    onFrameBuffer: (buffer, frame) => { shots.push({ buffer, frame }); },
  });
  shots.sort((a, b) => a.frame - b.frame);
  const frames = [];
  for (let i = 0; i < shots.length; i += 10) {
    const pics = shots.slice(i, i + 10).map((s) => s.buffer.toString('base64'));
    for (const p of await page.evaluate(toWebp, { pics, quality: ANIM.webp.quality })) frames.push(Buffer.from(p, 'base64'));
    onProgress(0.8 + (0.2 * frames.length) / shots.length);
  }
  await writeFile(out, animatedWebp(frames));
}
