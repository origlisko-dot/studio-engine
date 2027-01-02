// The opening (D-066), "headlines in motion": a line of the site's own words, word by word and very large, its
// last word in the accent colour; then the site's first screen arrives on a card. Before a tour in a phone, the
// card ends exactly where the phone's screen begins, so the phone grows around it; and when the tour's first words
// are this same line, the line shrinks into them, so it is not shown twice.
import React from 'react';
import { Easing, Img, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { Caption, captionLayout } from './Caption.jsx';
import { DeviceShot } from './Device.jsx';
import { laptopBody, PHONE, productArea } from './geometry.js';
import { ProductShot } from './Product.jsx';
import { fitText } from './parts.jsx';
import { WORD_START, WORD_STEP } from './timeline.js';

const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };
const PAD = 0.16; // em: how far a line's band reaches below it (half that above)
const lerp = (a, b, m) => a + (b - a) * m;
const HANDOFF = 18; // frames: the line shrinking into the first caption, at the end of the opening

/** `handoff`: the tour's first words, when they are the opening's line and follow it in the phone; else null. */
export const Hook = ({ props, g, scene, toPhone, handoff = null }) => {
  const frame = useCurrentFrame(), { fps } = useVideoConfig();
  const look = props.look, k = props.scale, n = scene.frames, box = g.hookWords;
  // Each line is a band that clips its words as they rise into it; the band reaches PAD past the line, below, so
  // the letters' tails show, and that much is kept free under the last line.
  const maxSize = Math.round(132 * k);
  const fit = fitText(props.hook.text, { family: look.display, weight: look.weight, width: box.w, maxLines: 4, maxSize, minSize: Math.round(56 * k), height: box.h - Math.ceil(PAD * maxSize), lineHeight: 1.04 });
  let count = 0;
  const lines = fit.lines.map((line) => line.split(' ').map((w) => ({ w, i: count++ })));
  const leave = interpolate(frame, [n - 16, n - 2], [0, 1], { ...CLAMP, easing: Easing.in(Easing.cubic) });
  const cardIn = spring({ frame: frame - (WORD_START + count * WORD_STEP), fps, config: { damping: 16, stiffness: 90, mass: 1 } });
  const cw = g.hookCard.w, ch = Math.round((cw * PHONE.h) / PHONE.w);
  const start = { x: g.hookCard.cx - cw / 2, y: g.hookCard.y, w: cw, h: ch };
  const end = toPhone ? g.phone.screen : start;
  const m = toPhone ? interpolate(frame, [n - 20, n], [0, 1], { ...CLAMP, easing: Easing.inOut(Easing.cubic) }) : 0;
  const rect = { x: lerp(start.x, end.x, m), y: lerp(start.y, end.y, m), w: lerp(start.w, end.w, m), h: lerp(start.h, end.h, m) };
  const fadeOut = toPhone ? 1 : 1 - leave;
  let deviceCard = null;
  if (props.tour?.device === 'device') {
    // The 3D phone itself arrives where the card would, below the line, and moves to where the tour starts. On
    // the last frame it is exactly as Device.jsx draws it first.
    const settle = interpolate(frame, [n - 20, n - 1], [0, 1], { ...CLAMP, easing: Easing.inOut(Easing.cubic) });
    const arrive = lerp(cardIn, 1, settle), to = g.phone.body;
    const body = { x: lerp(start.x, to.x, settle), y: lerp(start.y, to.y, settle), w: lerp(start.w, to.w, settle), h: lerp(start.h, to.h, settle) };
    deviceCard = <DeviceShot src={props.assets + props.hook.card} body={body} style={{ opacity: Math.min(1, arrive * 1.5),
      transform: settle === 1 ? 'translateY(0px) scale(1.0000)' : `perspective(2000px) translateY(${Math.round((1 - arrive) * 420)}px) rotateX(${((1 - arrive) * 22).toFixed(2)}deg) rotate(${((1 - settle) * (props.dir === 'rtl' ? 2.5 : -2.5)).toFixed(2)}deg)` }} />;
  }
  if (props.tour?.device === 'laptop') {
    // The 3D laptop arrives nearly shut and opens its lid (D-074), then moves to where the tour starts.
    const settle = interpolate(frame, [n - 20, n - 1], [0, 1], { ...CLAMP, easing: Easing.inOut(Easing.cubic) });
    const arrive = lerp(cardIn, 1, settle), to = laptopBody(g), opening = props.tour.opening || [];
    const below = Math.max(start.y, box.y + lines.length * fit.size * 1.04 + 50 * k);
    const h0 = g.wide ? to.h : Math.max(260 * k, Math.min(to.h * 0.9, g.H - below - 50 * k)), w0 = (h0 * to.w) / to.h;
    const from = g.wide ? to : { x: (g.W - w0) / 2, y: Math.max(below, Math.min(to.y + (to.h - h0) / 2, g.H - h0 - 50 * k)), w: w0, h: h0 };
    const body = { x: lerp(from.x, to.x, settle), y: lerp(from.y, to.y, settle), w: lerp(from.w, to.w, settle), h: lerp(from.h, to.h, settle) };
    const begin = Math.max(0, Math.min(WORD_START + count * WORD_STEP + 4, n - 4 - opening.length));
    const shot = opening[Math.max(0, frame - begin)];
    deviceCard = <DeviceShot laptop src={props.assets + (shot ? props.tour.dir + shot : props.hook.card)} body={body} style={{ opacity: Math.min(1, arrive * 1.5),
      transform: `translateY(${Math.round((1 - arrive) * 300)}px) scale(1.0000)` }} />;
  }
  if (props.product) {
    // Before the product's scene the product itself arrives, and settles where that scene starts (D-071).
    const settle = interpolate(frame, [n - 20, n - 1], [0, 1], { ...CLAMP, easing: Easing.inOut(Easing.cubic) });
    const arrive = lerp(cardIn, 1, settle), to = productArea(g);
    const from = g.wide ? to : { x: to.x, y: start.y, w: to.w, h: Math.max(200 * k, Math.min(to.h, g.H - start.y - 60 * k)) };
    const area = { x: to.x, w: to.w, y: lerp(from.y, to.y, settle), h: lerp(from.h, to.h, settle) };
    deviceCard = <ProductShot props={props} area={area} i={0} style={{ opacity: Math.min(1, arrive * 1.5),
      transform: `translateY(${Math.round((1 - arrive) * 300)}px) scale(0.9600)` }} />;
  }
  // Handing over: the line shrinks to the caption's size and place while it fades, and the caption fades in.
  let words = { opacity: 1 - leave, transform: 'none' }, caption = null;
  if (handoff) {
    const cap = captionLayout(props, g.words, handoff.text, handoff.count, g.wide);
    const e = interpolate(frame, [n - HANDOFF, n - 1], [0, 1], { ...CLAMP, easing: Easing.inOut(Easing.cubic) });
    const s = lerp(1, cap.fit.size / fit.size, e), dy = lerp(0, cap.headingTop - box.y, e);
    words = { opacity: interpolate(e, [0.35, 0.85], [1, 0], CLAMP), transform: `translateY(${dy.toFixed(1)}px) scale(${s.toFixed(4)})` };
    const appear = interpolate(e, [0.3, 0.95], [0, 1], CLAMP);
    caption = appear > 0 ? <Caption props={props} box={g.words} text={handoff.text} index={handoff.stop} count={handoff.count} tag={handoff.tag} appear={appear} center={g.wide} /> : null;
  }
  return (
    <>
      <div data-words="hook" style={{ position: 'absolute', left: box.x, top: box.y, width: box.w, direction: props.dir, textAlign: 'start',
        opacity: words.opacity, transform: words.transform, transformOrigin: props.dir === 'rtl' ? 'top right' : 'top left' }}>
        {lines.map((ws, li) => (
          <div key={li} style={{ font: `${look.weight} ${fit.size}px/1.04 ${look.display}`, letterSpacing: '-0.02em', whiteSpace: 'nowrap',
            overflowX: 'visible', overflowY: 'clip', paddingTop: `${PAD / 2}em`, marginTop: `-${PAD / 2}em`, paddingBottom: `${PAD}em`, marginBottom: `-${PAD}em` }}>
            {ws.map(({ w, i }, j) => {
              const p = spring({ frame: frame - WORD_START - i * WORD_STEP, fps, config: { damping: 200 } });
              return (
                <React.Fragment key={i}>
                  {j ? ' ' : null}
                  <span style={{ display: 'inline-block', color: i === count - 1 ? look.accent : look.ink, opacity: Math.min(1, p * 1.6), transform: `translateY(${((1 - p) * 0.9).toFixed(3)}em)` }}>{w}</span>
                </React.Fragment>
              );
            })}
          </div>
        ))}
      </div>
      {caption}
      {deviceCard ?? <div style={{ position: 'absolute', left: Math.round(rect.x), top: Math.round(rect.y), width: Math.round(rect.w), height: Math.round(rect.h), borderRadius: Math.round(rect.w * 0.12), overflow: 'hidden',
        opacity: Math.min(1, cardIn * 1.5) * fadeOut, boxShadow: `0 ${Math.round(rect.w * 0.08)}px ${Math.round(rect.w * 0.2)}px rgba(0,0,0,.5)`,
        transform: `perspective(2000px) translateY(${Math.round((1 - cardIn) * 420)}px) rotateX(${((1 - cardIn) * 22).toFixed(2)}deg) rotate(${((1 - m) * (props.dir === 'rtl' ? 2.5 : -2.5)).toFixed(2)}deg)` }}>
        <Img src={props.assets + props.hook.card} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top', display: 'block' }} />
      </div>}
    </>
  );
};
