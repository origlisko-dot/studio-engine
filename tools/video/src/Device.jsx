// The device tour (D-068): the site's tour photographs on the screen of a real 3D phone, photographed
// frame by frame on the studio's own renderer (capture.mjs), with each stop's own words beside it.
import React from 'react';
import { Easing, Img, interpolate, useCurrentFrame } from 'remotion';
import { Caption } from './Caption.jsx';
import { rise } from './motion.js';
import { EXIT } from './timeline.js';

const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };
// The photograph carries the phone's perspective, its bezel and its shadow, so it maps onto a rect a
// little larger than the flat phone's.
const MARGIN = 1.16;

export const Device = ({ props, g, afterHook, handoff = null }) => {
  const frame = useCurrentFrame();
  const t = props.tour, n = t.frames.length, i = Math.min(n - 1, frame), base = props.assets + t.dir;
  const words = t.words.find((w) => i >= w.from && i < w.to);
  const fadeIn = words && words === handoff ? 1 : words ? (i - words.from + 1) / 10 : 0;
  const appear = words ? Math.max(0, Math.min(1, fadeIn, (words.to - i) / 8)) : 0;
  const leave = interpolate(frame, [n - EXIT, n], [0, 1], { ...CLAMP, easing: Easing.in(Easing.cubic) });
  const b = g.phone.body, w = Math.round(b.w * MARGIN), h = Math.round(b.h * MARGIN);
  const arrive = afterHook ? 1 : rise(frame, 0, 20);
  return (
    <>
      <Img src={base + t.frames[i]} style={{ position: 'absolute', left: Math.round(b.x + b.w / 2 - w / 2), top: Math.round(b.y + b.h / 2 - h / 2 + (1 - arrive) * b.h * 0.25),
        width: w, height: h, display: 'block', opacity: Math.min(arrive, 1 - leave), transform: `translateY(${Math.round((1 - arrive) * 40 + leave * 160)}px)` }} />
      {words && appear > 0 && leave < 1 ? (
        <Caption props={props} box={g.words} text={words.text} index={words.stop} count={words.count} appear={appear * (1 - leave)} center={g.wide} />
      ) : null}
    </>
  );
};
