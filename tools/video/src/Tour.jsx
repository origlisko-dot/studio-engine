// The tour (D-066): the site as photographed frame by frame while it scrolls (capture.mjs), in a phone or in a
// browser window that a slow camera moves around, with each stop's own words beside it.
import React from 'react';
import { Easing, Img, interpolate, useCurrentFrame } from 'remotion';
import { Caption } from './Caption.jsx';
import { keyed, rise } from './motion.js';
import { Phone, Window } from './parts.jsx';
import { CROSSFADE, EXIT, TURN } from './timeline.js';

const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };

/** The page on screen at tour frame `i`: its photograph, and across a jump the one before it fading out. */
export const Screen = ({ t, base, i, w, h, sign = 1 }) => {
  // Another page of the site (D-078) slides in from the side the reading goes to.
  const turn = (t.turns || []).find((c) => c > 0 && c <= i && i < c + TURN);
  if (turn != null) {
    const e = Easing.inOut(Easing.cubic)((i - turn + 1) / (TURN + 1));
    const at = (j, x, extra) => <Img src={base + t.frames[j]} style={{ position: 'absolute', left: Math.round(x), top: 0, width: w, height: h, display: 'block', ...extra }} />;
    return <>{at(turn - 1, -sign * e * w * 0.35, { filter: `brightness(${(1 - 0.45 * e).toFixed(3)})` })}{at(i, sign * (1 - e) * w, { boxShadow: '0 0 40px rgba(0,0,0,.45)' })}</>;
  }
  const cut = [...t.cuts].reverse().find((c) => c > 0 && c <= i && i < c + CROSSFADE);
  const img = (j, extra) => <Img src={base + t.frames[j]} style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, display: 'block', ...extra }} />;
  return (
    <>
      {img(i)}
      {cut != null ? img(cut - 1, { opacity: 1 - (i - cut) / CROSSFADE }) : null}
    </>
  );
};

/** The camera's angle and distance at each frame: still at a stop and moving in slowly, swinging between stops. */
export function camera(t, frame, swing) {
  const yaw = [], size = [];
  t.holds.forEach((h, s) => {
    const a = (s % 2 ? 1 : -1) * swing;
    yaw.push([h.from, a], [h.to, a]);
    size.push([h.from, 1], [h.to, 1.06]);
    const next = t.holds[s + 1];
    if (next && next.from - h.to > 6) size.push([Math.round((h.to + next.from) / 2), 0.95]);
  });
  const dedupe = (keys) => keys.filter((k, j) => j === 0 || k[0] > keys[j - 1][0]);
  return { yaw: keyed(frame, dedupe(yaw)), size: keyed(frame, dedupe(size), Easing.inOut(Easing.sin)) };
}

/** `handoff`: the first words, already on screen when the opening hands its line over to them (Hook.jsx). */
export const Tour = ({ props, g, afterHook, handoff = null }) => {
  const frame = useCurrentFrame();
  const t = props.tour, n = t.frames.length, i = Math.min(n - 1, frame), base = props.assets + t.dir;
  const words = t.words.find((w) => i >= w.from && i < w.to);
  const fadeIn = words && words === handoff ? 1 : words ? (i - words.from + 1) / 10 : 0;
  const appear = words ? Math.max(0, Math.min(1, fadeIn, (words.to - i) / 8)) : 0;
  const leave = interpolate(frame, [n - EXIT, n], [0, 1], { ...CLAMP, easing: Easing.in(Easing.cubic) });
  const sign = props.dir === 'rtl' ? -1 : 1;
  const here = t.pages ? [...t.pages].reverse().find((p) => p.from <= i) : null;
  let device;
  if (t.device === 'phone') {
    const p = g.phone, arrive = afterHook ? 1 : rise(frame, 0, 20);
    // After the opening the phone starts exactly where its card ended, then the camera eases in.
    const settle = afterHook ? rise(frame, 0, 30) : 1;
    const cam = camera(t, frame, 5);
    device = (
      <Phone g={p} bodyOpacity={afterHook ? rise(frame, 0, 12) : 1}
        style={{ transformOrigin: '50% 40%', opacity: 1 - leave,
          transform: `perspective(2400px) translateY(${Math.round((1 - arrive) * p.body.h * 0.6 + leave * 160)}px) rotateY(${(cam.yaw * sign * settle).toFixed(2)}deg) rotateX(${(2 * settle).toFixed(2)}deg) scale(${((1 + (cam.size - 1) * settle) * (1 - leave * 0.1)).toFixed(4)})` }}>
        <Screen t={t} base={base} i={i} sign={sign} w={p.screen.w} h={p.screen.h} />
      </Phone>
    );
  } else {
    const w = g.window, arrive = rise(frame, 0, 24);
    const cam = camera(t, frame, 11);
    device = (
      <div style={{ position: 'absolute', inset: 0, perspective: 2600, perspectiveOrigin: '50% 30%' }}>
        <Window g={w} look={props.look} address={here ? here.address : t.address}
          style={{ transformOrigin: '50% 50%', opacity: (1 - leave) * Math.min(1, arrive * 1.5),
            transform: `translateY(${Math.round((1 - arrive) * 260 + leave * 140)}px) rotateX(${(9 - 4 * (cam.size - 1)).toFixed(2)}deg) rotateY(${(cam.yaw * sign).toFixed(2)}deg) scale(${(cam.size * (1 - leave * 0.12)).toFixed(4)})` }}>
          <Screen t={t} base={base} i={i} sign={sign} w={w.page.w} h={w.page.h} />
        </Window>
      </div>
    );
  }
  return (
    <>
      {device}
      {words && appear > 0 && leave < 1 ? (
        <Caption props={props} box={g.words} text={words.text} index={words.stop} count={words.count} tag={words.tag} appear={appear * (1 - leave)} center={g.wide} />
      ) : null}
    </>
  );
};
