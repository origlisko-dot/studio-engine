// The product's film as a scene (D-071): the frames of the site's scroll film, large over the backdrop, resting
// on each chapter with that chapter's title.
import React from 'react';
import { Easing, Img, interpolate, useCurrentFrame } from 'remotion';
import { Caption } from './Caption.jsx';
import { alpha } from './color.js';
import { productArea, productRect } from './geometry.js';
import { rise } from './motion.js';
import { EXIT } from './timeline.js';

const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };
// A close-up can run off its frame: the frame's edges fade, as they do on the site.
const EDGE = 'linear-gradient(to bottom, transparent, #000 3%, #000 93%, transparent), linear-gradient(to right, transparent, #000 3%, #000 97%, transparent)';

/** The product at frame `i` of its scene, fitted into `area`, with a soft light behind it. */
export const ProductShot = ({ props, area, i, style }) => {
  const p = props.product, glow = Math.round(Math.max(area.w, area.h) * 0.95), r = productRect(p, area, p.at[i]);
  // A close-up may reach a little past its room, and fades out there before it meets the words.
  const room = Math.round(Math.min(area.w, area.h) * 0.08);
  const clip = `linear-gradient(to bottom, transparent ${area.y - room}px, #000 ${area.y}px, #000 ${area.y + area.h}px, transparent ${area.y + area.h + room * 2}px)`;
  return (
    <div style={{ position: 'absolute', inset: 0, transformOrigin: `${area.x + area.w / 2}px ${area.y + area.h / 2}px`, ...style }}>
      <div style={{ position: 'absolute', left: area.x + area.w / 2 - glow / 2, top: area.y + area.h / 2 - glow / 2, width: glow, height: glow, borderRadius: '50%',
        background: `radial-gradient(closest-side, ${alpha(props.look.accent, 0.22)}, transparent)` }} />
      <div style={{ position: 'absolute', inset: 0, maskImage: clip, WebkitMaskImage: clip }}>
        <Img src={props.assets + p.dir + p.files[p.map[i]]} style={{ position: 'absolute', ...r, display: 'block',
          maskImage: EDGE, WebkitMaskImage: EDGE, maskComposite: 'intersect', WebkitMaskComposite: 'source-in' }} />
      </div>
    </div>
  );
};

export const Product = ({ props, g, afterHook }) => {
  const frame = useCurrentFrame(), p = props.product, n = p.map.length, i = Math.min(n - 1, frame);
  const words = p.words.find((w) => i >= w.from && i < w.to);
  const appear = words ? Math.max(0, Math.min(1, (i - words.from + 1) / 10, (words.to - i) / 8)) : 0;
  const leave = interpolate(frame, [n - EXIT, n], [0, 1], { ...CLAMP, easing: Easing.in(Easing.cubic) });
  const arrive = afterHook ? 1 : rise(frame, 0, 20);
  // A slow push in over the whole scene keeps the rests alive.
  const push = 0.96 + (props.calm ? 0 : 0.06 * (i / Math.max(1, n - 1)));
  return (
    <>
      <ProductShot props={props} area={productArea(g)} i={i} style={{ opacity: Math.min(arrive, 1 - leave),
        transform: `translateY(${Math.round((1 - arrive) * 80)}px) scale(${(push * (1 - leave * 0.08)).toFixed(4)})` }} />
      {words && appear > 0 && leave < 1 ? (
        <Caption props={props} box={g.words} text={words.text} index={words.stop} count={words.count} appear={appear * (1 - leave)} center={g.wide} />
      ) : null}
    </>
  );
};
