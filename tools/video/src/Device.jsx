// The device tour (D-068): the site's tour photographs on the screen of a real 3D phone, photographed
// frame by frame on the studio's own renderer (capture.mjs), with each stop's own words beside it. The
// phone's turn and the cross-fades on its screen are in the photographs; here it arrives, leaves and casts a shadow.
import React from 'react';
import { Easing, Img, interpolate, useCurrentFrame } from 'remotion';
import { Caption } from './Caption.jsx';
import { deviceRect, laptopBody, laptopRect } from './geometry.js';
import { rise } from './motion.js';
import { EXIT } from './timeline.js';

const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };

/** One photograph of the 3D phone, placed so the phone covers `body`, with a soft shadow that follows its outline. */
export const DeviceShot = ({ src, body, style, laptop = false }) => (
  <Img src={src} style={{ position: 'absolute', ...(laptop ? laptopRect(body) : deviceRect(body)), display: 'block',
    filter: `drop-shadow(0 ${Math.round(body.h * 0.035)}px ${Math.round(body.h * 0.04)}px rgba(0,0,0,.42))`, ...style }} />
);

export const Device = ({ props, g, afterHook, handoff = null }) => {
  const frame = useCurrentFrame();
  const t = props.tour, n = t.frames.length, i = Math.min(n - 1, frame), base = props.assets + t.dir;
  const words = t.words.find((w) => i >= w.from && i < w.to);
  const fadeIn = words && words === handoff ? 1 : words ? (i - words.from + 1) / 10 : 0;
  const appear = words ? Math.max(0, Math.min(1, fadeIn, (words.to - i) / 8)) : 0;
  const leave = interpolate(frame, [n - EXIT, n], [0, 1], { ...CLAMP, easing: Easing.in(Easing.cubic) });
  const laptop = t.device === 'laptop', body = laptop ? laptopBody(g) : g.phone.body;
  const arrive = afterHook ? 1 : rise(frame, 0, 20);
  return (
    <>
      <DeviceShot src={base + t.frames[i]} body={body} laptop={laptop} style={{ opacity: Math.min(arrive, 1 - leave),
        transform: `translateY(${Math.round((1 - arrive) * body.h * 0.3 + leave * 160)}px) scale(${(1 - leave * 0.1).toFixed(4)})` }} />
      {words && appear > 0 && leave < 1 ? (
        <Caption props={props} box={g.words} text={words.text} index={words.stop} count={words.count} tag={words.tag} appear={appear * (1 - leave)} center={g.wide} />
      ) : null}
    </>
  );
};
