// The device tour (D-068): the site's tour photographs on the screen of a real 3D phone, photographed
// frame by frame on the studio's own renderer (capture.mjs), with each stop's own words beside it.
import React from 'react';
import { Easing, Img, interpolate, useCurrentFrame } from 'remotion';
import { Caption } from './Caption.jsx';
import { rise } from './motion.js';
import { CROSSFADE, EXIT } from './timeline.js';

const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };
// The photograph carries the phone's perspective, its bezel and its shadow, so it maps onto a rect a
// little larger than the flat phone's.
export const MARGIN = 1.16;

/** The photo's rect, centered on the phone's body before any vertical arrival offset. */
export function deviceRect(body, margin, offsetY = 0) {
  const { x, y, w, h } = body;
  const width = Math.round(w * margin), height = Math.round(h * margin);
  return { left: Math.round(x + w / 2 - width / 2), top: Math.round(y + h / 2 - height / 2 + offsetY), width, height };
}

export const Device = ({ props, g, afterHook, handoff = null }) => {
  const frame = useCurrentFrame();
  const t = props.tour, n = t.frames.length, i = Math.min(n - 1, frame), base = props.assets + t.dir;
  const words = t.words.find((w) => i >= w.from && i < w.to);
  const fadeIn = words && words === handoff ? 1 : words ? (i - words.from + 1) / 10 : 0;
  const appear = words ? Math.max(0, Math.min(1, fadeIn, (words.to - i) / 8)) : 0;
  const leave = interpolate(frame, [n - EXIT, n], [0, 1], { ...CLAMP, easing: Easing.in(Easing.cubic) });
  const body = g.phone.body;
  const arrive = afterHook ? 1 : rise(frame, 0, 20);
  const cut = [...t.cuts].reverse().find((c) => c > 0 && c <= i && i < c + CROSSFADE);
  const fade = cut == null ? 0 : 1 - (i - cut) / CROSSFADE;
  const img = (j, extra) => <Img src={base + t.frames[j]} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block', ...extra }} />;
  return (
    <>
      <div style={{ position: 'absolute', ...deviceRect(body, MARGIN, (1 - arrive) * body.h * 0.25), isolation: 'isolate',
        opacity: Math.min(arrive, 1 - leave), transform: `translateY(${Math.round((1 - arrive) * 40 + leave * 160)}px)` }}>
        {/* Blend the two transparent photos without their shared opaque screen dipping in opacity. */}
        {cut != null ? img(cut - 1, { opacity: fade }) : null}
        {img(i, cut != null ? { opacity: 1 - fade, mixBlendMode: 'plus-lighter' } : null)}
      </div>
      {words && appear > 0 && leave < 1 ? (
        <Caption props={props} box={g.words} text={words.text} index={words.stop} count={words.count} appear={appear * (1 - leave)} center={g.wide} />
      ) : null}
    </>
  );
};
