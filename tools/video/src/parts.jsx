// Pieces the promo scenes share (D-066): the site's fonts, the background, a phone and a browser window, words
// fitted to a box, the sample label, and a check that our words stay inside the format's safe area.
import React, { useEffect, useLayoutEffect, useState } from 'react';
import { AbsoluteFill, cancelRender, continueRender, delayRender, getRemotionEnvironment, useCurrentFrame } from 'remotion';
import { alpha } from './color.js';
import { FORMATS, insideSafe, safeArea } from './formats.js';
import { wordsOf } from './timeline.js';

/** Load the site's own fonts (from its export) before the first frame. A font that does not load stops the render. */
export function useFonts(fonts) {
  const [handle] = useState(() => (fonts && fonts.length ? delayRender("The site's fonts") : null));
  useEffect(() => {
    if (handle == null) return;
    Promise.all(fonts.map((f) => new FontFace(f.family, `url("${f.url}")`, { weight: String(f.weight || 'normal'), style: f.style || 'normal' })
      .load().then((face) => document.fonts.add(face))))
      .then(() => continueRender(handle))
      .catch((e) => cancelRender(new Error(`A font of the site did not load: ${e && e.message ? e.message : e}`)));
  }, [handle]);
}

/** The site's background with two soft lights in its accent colour, drifting slowly (`still`: held, D-072). */
export const Backdrop = ({ look, W, H, still = false }) => {
  const frame = useCurrentFrame(), t = still ? 0 : frame / 30;
  const big = Math.max(W, H);
  return (
    <AbsoluteFill style={{ background: look.bg, overflow: 'hidden' }}>
      <div style={{ position: 'absolute', left: `${18 + 6 * Math.sin(t / 5)}%`, top: `${14 + 4 * Math.cos(t / 6)}%`, width: big * 1.1, height: big * 1.1, transform: 'translate(-50%, -50%)', background: `radial-gradient(circle, ${alpha(look.accent, 0.2)} 0%, transparent 60%)` }} />
      <div style={{ position: 'absolute', left: `${84 - 5 * Math.sin(t / 7)}%`, top: `${82 + 4 * Math.sin(t / 4)}%`, width: big * 0.9, height: big * 0.9, transform: 'translate(-50%, -50%)', background: `radial-gradient(circle, ${alpha(look.accent, 0.12)} 0%, transparent 62%)` }} />
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,.28) 100%)' }} />
    </AbsoluteFill>
  );
};

/** A plain phone, no brand's shape: a body, a screen with round corners, and what is on the screen. */
export const Phone = ({ g, style, bodyOpacity = 1, children }) => {
  const { body, screen, bezel } = g, r = Math.round(screen.w * 0.12);
  return (
    <div style={{ position: 'absolute', left: body.x, top: body.y, width: body.w, height: body.h, ...style }}>
      <div style={{ position: 'absolute', inset: 0, borderRadius: r + bezel, opacity: bodyOpacity, background: 'linear-gradient(150deg, #2e302f, #0b0c0c 56%, #1f2120)',
        boxShadow: `0 ${Math.round(screen.w * 0.09)}px ${Math.round(screen.w * 0.22)}px rgba(0,0,0,.55), 0 0 0 2px rgba(255,255,255,.08) inset` }} />
      <div style={{ position: 'absolute', left: bezel, top: bezel, width: screen.w, height: screen.h, borderRadius: r, overflow: 'hidden', background: '#000' }}>{children}</div>
    </div>
  );
};

/** A plain browser window: a top bar with three dots and the site's address, and the page under it. */
export const Window = ({ g, look, address, style, children }) => {
  const { frame, bar, page } = g, h = bar.h, rad = Math.round(h * 0.42);
  return (
    <div style={{ position: 'absolute', left: frame.x, top: frame.y, width: frame.w, height: frame.h, borderRadius: rad, overflow: 'hidden', background: '#0d0e0e',
      boxShadow: `0 ${Math.round(frame.w * 0.04)}px ${Math.round(frame.w * 0.1)}px rgba(0,0,0,.5), 0 0 0 1px rgba(255,255,255,.1) inset`, ...style }}>
      <div style={{ position: 'absolute', left: 0, top: 0, width: bar.w, height: h, background: '#1b1d1c', display: 'flex', alignItems: 'center', gap: Math.round(h * 0.22), paddingInline: Math.round(h * 0.45), boxSizing: 'border-box' }}>
        {['#ff5f57', '#febc2e', '#28c840'].map((c) => <span key={c} style={{ width: Math.round(h * 0.26), height: Math.round(h * 0.26), borderRadius: '50%', background: c, opacity: 0.85, flex: 'none' }} />)}
        {address ? (
          <span dir="ltr" style={{ marginInline: 'auto', padding: `${Math.round(h * 0.1)}px ${Math.round(h * 0.5)}px`, borderRadius: 999, background: '#2a2c2b', color: '#c9cbc7', font: `500 ${Math.round(h * 0.36)}px/1.2 ${look.font}`, whiteSpace: 'nowrap', maxWidth: '60%', overflow: 'hidden', textOverflow: 'ellipsis' }}>{address}</span>
        ) : null}
      </div>
      <div style={{ position: 'absolute', left: 0, top: h, width: page.w, height: page.h, overflow: 'hidden', background: '#000' }}>{children}</div>
    </div>
  );
};

let ctx = null;
const measure = (font, text) => {
  if (!ctx) ctx = document.createElement('canvas').getContext('2d');
  ctx.font = font;
  return ctx.measureText(text).width;
};
const breakLines = (font, words, width) => {
  const lines = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (!cur || measure(font, t) <= width) cur = t; else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  return lines;
};
/**
 * The largest size, from maxSize down to minSize in steps of 2, at which `text` fits `width` in at most `maxLines`
 * lines and in `height`, measured with the loaded font. When even minSize is too large, the last words give way to "…".
 */
export function fitText(text, { family, weight = 700, width, maxLines = 3, maxSize = 88, minSize = 40, height = Infinity, lineHeight = 1.1 }) {
  let words = wordsOf(text);
  for (let size = maxSize; size >= minSize; size -= 2) {
    const font = `${weight} ${size}px ${family}`, lines = breakLines(font, words, width);
    if (lines.length <= maxLines && lines.every((l) => measure(font, l) <= width) && lines.length * size * lineHeight <= height) return { size, lines, cut: false };
  }
  const font = `${weight} ${minSize}px ${family}`;
  while (words.length > 1) {
    words = words.slice(0, -1);
    const lines = breakLines(font, [...words.slice(0, -1), `${words[words.length - 1]}…`], width);
    if (lines.length <= maxLines && lines.every((l) => measure(font, l) <= width)) return { size: minSize, lines, cut: true };
  }
  return { size: minSize, lines: [words[0] || ''], cut: true };
}

/** "Sample content" on every frame of a video made from a site that still has sample copy, at the top of the safe
 * area, where geometry() keeps a band clear of other words. */
export const SampleTag = ({ props }) => {
  const s = safeArea(props.format), k = props.scale;
  return (
    <div data-words="sample" style={{ position: 'absolute', top: s.top, [props.dir === 'rtl' ? 'right' : 'left']: s.left, direction: props.dir,
      font: `700 ${Math.round(34 * k)}px/1.2 ${props.look.font}`, color: '#111312', background: '#ffd84d', padding: `${Math.round(10 * k)}px ${Math.round(22 * k)}px`,
      borderRadius: 999, boxShadow: '0 8px 24px rgba(0,0,0,.35)', whiteSpace: 'nowrap' }}>{props.text.sample}</div>
  );
};

const BLOCKS = new Set(['block', 'flex', 'grid', 'inline-block', 'inline-flex', 'inline-grid', 'list-item', 'flow-root']);

/**
 * Where an element marked data-words shows, in px of the page, or null when none of it can be seen. The union of
 * its text, each piece as tall as the box its lines are laid out in (not its font's whole height) and cut by every
 * box that clips it, and of every box inside it that paints (a background, an icon). Opacity under 0.05 is unseen.
 */
function shownRect(el, root) {
  const styles = new Map();
  const css = (e) => { if (!styles.has(e)) styles.set(e, getComputedStyle(e)); return styles.get(e); };
  const seen = (e) => { for (; e && e !== root; e = e.parentElement) if (parseFloat(css(e).opacity) < 0.05) return false; return true; };
  const clip = (r, from) => {
    const c = { ...r };
    for (let a = from; a && a !== root; a = a.parentElement) {
      const s = css(a), b = a.getBoundingClientRect();
      if (s.overflowX !== 'visible') { c.left = Math.max(c.left, b.left); c.right = Math.min(c.right, b.right); }
      if (s.overflowY !== 'visible') { c.top = Math.max(c.top, b.top); c.bottom = Math.min(c.bottom, b.bottom); }
    }
    return c;
  };
  let out = null;
  const add = (c) => {
    if (c.right - c.left < 0.5 || c.bottom - c.top < 0.5) return;
    out = out ? { left: Math.min(out.left, c.left), top: Math.min(out.top, c.top), right: Math.max(out.right, c.right), bottom: Math.max(out.bottom, c.bottom) } : c;
  };
  for (const e of [el, ...el.querySelectorAll('*')]) {
    if (!seen(e)) continue;
    const s = css(e);
    if (s.backgroundColor !== 'rgba(0, 0, 0, 0)' || s.backgroundImage !== 'none' || e.localName === 'svg') {
      const r = e.getBoundingClientRect();
      add(clip({ left: r.left, top: r.top, right: r.right, bottom: r.bottom }, e.parentElement));
    }
    let block = e;
    while (block !== el && !BLOCKS.has(css(block).display)) block = block.parentElement;
    const lines = block.getBoundingClientRect();
    for (const n of e.childNodes) {
      if (n.nodeType !== Node.TEXT_NODE || !n.data.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) add(clip({ left: r.left, right: r.right, top: Math.max(r.top, lines.top), bottom: Math.min(r.bottom, lines.bottom) }, e));
    }
  }
  return out;
}

/** Our words (elements marked data-words) that are seen outside the format's safe area by more than 2 px. */
function wordsOutside(format) {
  const root = document.querySelector('[data-promo-root]');
  const o = root && root.getBoundingClientRect();
  if (!o || o.width < 1) return null; // not laid out yet
  const k = o.width / FORMATS[format].w, bad = [];
  for (const el of root.querySelectorAll('[data-words]')) {
    const r = shownRect(el, root);
    if (!r) continue;
    const box = { x: (r.left - o.left) / k, y: (r.top - o.top) / k, w: (r.right - r.left) / k, h: (r.bottom - r.top) / k };
    if (!insideSafe(format, box, 2)) bad.push(`${el.dataset.words} [${Math.round(box.x)}, ${Math.round(box.y)}, ${Math.round(box.x + box.w)}, ${Math.round(box.y + box.h)}]`);
  }
  return bad;
}

/**
 * Stops the render when any of our words is seen outside the format's safe area, on any frame. The site's own
 * words, in the phone or the window, are not ours. It measures once the frame is laid out (Remotion attaches the
 * video to the page after its first render), and holds the frame until then. In the Studio it only warns.
 */
export const SafeCheck = ({ format }) => {
  const frame = useCurrentFrame();
  useLayoutEffect(() => {
    const rendering = getRemotionEnvironment().isRendering;
    const handle = rendering ? delayRender(`Checking where the words are at frame ${frame}`) : null;
    let raf = 0, tries = 0, open = true;
    const release = () => { if (open && handle != null) continueRender(handle); open = false; };
    const run = () => {
      const bad = wordsOutside(format);
      if (bad == null && ++tries < 60) { raf = requestAnimationFrame(run); return; }
      const problem = bad == null ? `The frame ${frame} was never laid out, so the words could not be checked.`
        : bad.length ? `Words outside the safe area of ${format} at frame ${frame}: ${bad.join('; ')}` : '';
      if (!problem) release();
      else if (rendering) { open = false; cancelRender(new Error(problem)); } else console.warn(problem);
    };
    raf = requestAnimationFrame(run);
    return () => { cancelAnimationFrame(raf); release(); };
  }, [frame, format]);
  return null;
};
