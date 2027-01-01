// A portfolio reel of several sites (D-078): an opening with the sites fanned out, a stretch of each site in its
// own colours and fonts, each wiping in over the one before, and a closing card with every site and the studio's
// own details. Its props come from reelProps() in lib/reel.mjs.
import React from 'react';
import { AbsoluteFill, Easing, Img, interpolate, Sequence, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { alpha } from './color.js';
import { DeviceShot } from './Device.jsx';
import { Icon, ICONS } from './EndCard.jsx';
import { DESKTOP, laptopBody, PHONE, reelAreas, reelStage, wallTiles } from './geometry.js';
import { rise } from './motion.js';
import { Backdrop, fitText, Phone, Window } from './parts.jsx';
import { EXIT, ON_DEVICE, WIPE, WORD_START, WORD_STEP } from './timeline.js';
import { camera, Screen } from './Tour.jsx';

const CLAMP = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };
const pad = (n) => String(n).padStart(2, '0');
const shapeOf = (props) => (props.reel.shape === 'desktop' ? DESKTOP.h / DESKTOP.w : PHONE.h / PHONE.w);

/** A site's first screen on a card. */
const Card = ({ props, part, w, h, style }) => (
  <div style={{ position: 'absolute', width: w, height: h, borderRadius: Math.round(Math.min(w, h) * (props.reel.shape === 'desktop' ? 0.05 : 0.11)), overflow: 'hidden', background: part.look.bg,
    boxShadow: `0 ${Math.round(w * 0.06)}px ${Math.round(w * 0.18)}px rgba(0,0,0,.55), 0 0 0 2px rgba(255,255,255,.12)`, ...style }}>
    <Img src={props.assets + part.card} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top', display: 'block' }} />
  </div>
);

const Opening = ({ props, g, scene }) => {
  const frame = useCurrentFrame(), { fps } = useVideoConfig();
  const look = props.look, k = props.scale, n = scene.frames, { words: box, wall } = reelAreas(g), sign = props.dir === 'rtl' ? -1 : 1;
  const brand = props.reel.brand, small = Math.round(38 * k), above = brand ? Math.round(small * 1.9) : 0;
  const maxSize = Math.round(140 * k);
  const fit = fitText(props.hook.text, { family: look.display, weight: look.weight, width: box.w, maxLines: 3, maxSize, minSize: Math.round(56 * k), height: box.h - above - Math.ceil(0.16 * maxSize), lineHeight: 1.04 });
  let count = 0;
  const lines = fit.lines.map((line) => line.split(' ').map((w) => ({ w, i: count++ })));
  const leave = interpolate(frame, [n - 14, n - 1], [0, 1], { ...CLAMP, easing: Easing.in(Easing.cubic) });
  // Up to five sites in a fan, the first in the middle and in front.
  const shown = props.reel.parts.slice(0, 5), m = shown.length, ratio = shapeOf(props), desk = props.reel.shape === 'desktop';
  const used = above + lines.length * fit.size * 1.04;
  const top = g.wide ? wall.y : Math.max(box.y + used + 60 * k, Math.min(wall.y, box.y + used + 120 * k));
  const room = { ...wall, y: top, h: wall.y + wall.h - top };
  const h = Math.round(Math.min(room.h * (desk ? 0.8 : 0.96), (room.w * (desk ? 0.62 : 0.5)) * ratio)), w = Math.round(h / ratio);
  const reach = m === 2 ? 0.6 : Math.ceil((m - 1) / 2), step = Math.max(0, Math.min(w * (desk ? 0.34 : 0.56), (room.w - w * (g.wide ? 1.15 : 0.95)) / 2 / reach));
  const cx = room.x + room.w / 2, cy = room.y + room.h / 2;
  const cards = shown.map((part, i) => {
    const side = i === 0 ? 0 : (i % 2 ? 1 : -1) * Math.ceil(i / 2), off = m === 2 ? (i ? 0.6 : -0.6) : side;
    const p = spring({ frame: frame - (WORD_START + Math.min(count, 6) * WORD_STEP) - i * 4, fps, config: { damping: 18, stiffness: 90 } });
    const drift = props.calm ? 0 : Math.sin(frame / 22 + i) * 6 * k;
    return (
      <Card key={i} props={props} part={part} w={w} h={h} style={{ left: Math.round(cx - w / 2), top: Math.round(cy - h / 2), opacity: Math.min(1, p * 1.6) * (1 - leave),
        transform: `translate(${(off * step * sign * p).toFixed(1)}px, ${((1 - p) * 380 * k + Math.abs(off) * 34 * k + drift + leave * 120 * k).toFixed(1)}px) rotate(${(off * (desk ? 5 : 7) * sign * p).toFixed(2)}deg) scale(${(1 - Math.abs(off) * 0.08).toFixed(3)})` }} />
    );
  }).reverse();
  return (
    <>
      {cards}
      <div data-words="hook" style={{ position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, direction: props.dir, textAlign: 'start', display: 'flex', flexDirection: 'column',
        justifyContent: g.wide ? 'center' : 'flex-start', opacity: 1 - leave }}>
        {brand ? <div style={{ color: look.accent, font: `600 ${small}px/1.2 ${look.font}`, height: above, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', opacity: rise(frame, 0, 12) }}><bdi>{brand}</bdi></div> : null}
        {lines.map((ws, li) => (
          <div key={li} style={{ font: `${look.weight} ${fit.size}px/1.04 ${look.display}`, letterSpacing: '-0.02em', whiteSpace: 'nowrap', overflowX: 'visible', overflowY: 'clip',
            paddingTop: '0.08em', marginTop: '-0.08em', paddingBottom: '0.16em', marginBottom: '-0.16em' }}>
            {ws.map(({ w: word, i }, j) => {
              const p = spring({ frame: frame - WORD_START - i * WORD_STEP, fps, config: { damping: 200 } });
              return (
                <React.Fragment key={i}>
                  {j ? ' ' : null}
                  <span style={{ display: 'inline-block', color: i === count - 1 ? look.accent : look.ink, opacity: Math.min(1, p * 1.6), transform: `translateY(${((1 - p) * 0.9).toFixed(3)}em)` }}>{word}</span>
                </React.Fragment>
              );
            })}
          </div>
        ))}
      </div>
    </>
  );
};

/** Beside a site's stretch: its number, its name, its main heading and its address. */
const SiteWords = ({ props, g, part, index, appear }) => {
  const look = part.look, k = props.scale, box = g.words, r = (v) => Math.round(v * k);
  const tight = box.h < r(260), label = r(tight ? 26 : 30), gap = r(tight ? 12 : 16), count = props.reel.parts.length;
  let room = box.h - label - gap - r(tight ? 8 : 24);
  const small = r(tight ? 30 : 32), lineH = small * 1.2;
  // The name comes first; the site's line keeps one row where there is room for both.
  const nameRoom = part.line && room > r(150) ? Math.max(room * 0.6, room - lineH - gap) : room;
  const name = fitText(part.name, { family: look.display, weight: look.weight, width: box.w, maxLines: Math.max(1, Math.min(2, Math.floor(nameRoom / (r(44) * 1.06)))), maxSize: r(g.wide ? 104 : 88), minSize: r(44), height: nameRoom, lineHeight: 1.06 });
  room -= name.lines.length * name.size * 1.06 + gap;
  const urlH = r(34) * 1.25 + gap, showUrl = !!part.url && room - urlH > (part.line ? r(90) : 0);
  if (showUrl) room -= urlH;
  const line = part.line && room >= lineH ? fitText(part.line, { family: look.font, weight: 500, width: box.w, maxLines: Math.max(1, Math.min(3, Math.floor(room / lineH))), maxSize: r(44), minSize: small, height: room, lineHeight: 1.2 }) : null;
  return (
    <div style={{ position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, display: 'flex', flexDirection: 'column', justifyContent: g.wide ? 'center' : 'flex-start' }}>
      <div data-words="site" style={{ direction: props.dir, textAlign: 'start', display: 'flex', flexDirection: 'column', gap, opacity: appear, transform: `translateY(${Math.round((1 - appear) * 24 * k)}px)` }}>
        <div style={{ color: look.mark, font: `600 ${label}px/1 ${look.font}`, letterSpacing: '0.08em' }}><span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{pad(index + 1)} / {pad(count)}</span></div>
        <div style={{ color: look.ink, font: `${look.weight} ${name.size}px/1.06 ${look.display}`, letterSpacing: '-0.015em' }}>{name.lines.map((l, i) => <div key={i}><bdi>{l}</bdi></div>)}</div>
        {line ? <div style={{ color: alpha(look.ink, 0.78), font: `500 ${line.size}px/1.2 ${look.font}` }}>{line.lines.map((l, i) => <div key={i}><bdi>{l}</bdi></div>)}</div> : null}
        {showUrl ? <div style={{ color: look.mark, font: `600 ${r(34)}px/1.25 ${look.font}`, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}><bdi dir="ltr">{part.url}</bdi></div> : null}
      </div>
    </div>
  );
};

/** One site's stretch. `wipes`: it wipes in over the stretch before; `last`: it leaves for the closing card. */
const Part = ({ props, g, index, wipes, last }) => {
  const frame = useCurrentFrame(), part = props.reel.parts[index], t = part.tour, n = t.frames.length, i = Math.min(n - 1, frame);
  const base = props.assets + t.dir, sign = props.dir === 'rtl' ? -1 : 1, k = props.scale;
  const wipe = wipes ? interpolate(frame, [0, WIPE], [0, 1], { ...CLAMP, easing: Easing.inOut(Easing.cubic) }) : 1;
  const arrive = rise(frame, wipes ? 4 : 0, wipes ? 26 : 20);
  const leave = last ? interpolate(frame, [n - EXIT, n], [0, 1], { ...CLAMP, easing: Easing.in(Easing.cubic) }) : 0;
  const appear = Math.max(0, Math.min(1, (frame - (wipes ? 8 : 0)) / 10)) * (1 - leave);
  const slide = `translateX(${Math.round((1 - arrive) * 220 * k * sign)}px) translateY(${Math.round(leave * 160)}px)`;
  // Every other site leans the other way.
  const lean = (index % 2 ? -1 : 1) * sign;
  let device;
  if (ON_DEVICE.includes(t.device)) {
    const laptop = t.device === 'laptop';
    device = <DeviceShot src={base + t.frames[i]} body={laptop ? laptopBody(g) : g.phone.body} laptop={laptop} style={{ opacity: Math.min(arrive, 1 - leave), transform: `${slide} scale(${(1 - leave * 0.1).toFixed(4)})` }} />;
  } else if (t.device === 'phone') {
    const p = g.phone, cam = camera(t, frame, 6);
    device = (
      <Phone g={p} style={{ transformOrigin: '50% 40%', opacity: Math.min(1, arrive * 1.5) * (1 - leave),
        transform: `perspective(2400px) ${slide} rotateY(${((cam.yaw - (1 - arrive) * 24) * lean).toFixed(2)}deg) rotateX(2deg) scale(${(cam.size * (1 - leave * 0.1)).toFixed(4)})` }}>
        <Screen t={t} base={base} i={i} w={p.screen.w} h={p.screen.h} />
      </Phone>
    );
  } else {
    const w = g.window, cam = camera(t, frame, 10);
    device = (
      <div style={{ position: 'absolute', inset: 0, perspective: 2600, perspectiveOrigin: '50% 30%' }}>
        <Window g={w} look={part.look} address={t.address} style={{ transformOrigin: '50% 50%', opacity: Math.min(1, arrive * 1.5) * (1 - leave),
          transform: `${slide} rotateX(8deg) rotateY(${(cam.yaw * lean).toFixed(2)}deg) scale(${(cam.size * (1 - leave * 0.12)).toFixed(4)})` }}>
          <Screen t={t} base={base} i={i} w={w.page.w} h={w.page.h} />
        </Window>
      </div>
    );
  }
  const hidden = `${((1 - wipe) * 100).toFixed(2)}%`, edge = Math.round(14 * k);
  return (
    <>
      <AbsoluteFill style={wipe < 1 ? { clipPath: sign > 0 ? `inset(0 0 0 ${hidden})` : `inset(0 ${hidden} 0 0)` } : undefined}>
        <Backdrop look={part.look} W={g.W} H={g.H} still={!!props.calm} />
        {device}
        {appear > 0 ? <SiteWords props={props} g={g} part={part} index={index} appear={appear} /> : null}
      </AbsoluteFill>
      {wipe > 0 && wipe < 1 ? <div style={{ position: 'absolute', top: 0, bottom: 0, width: edge, left: Math.round((sign > 0 ? 1 - wipe : wipe) * g.W - edge / 2), background: part.look.accent }} /> : null}
    </>
  );
};

const Closing = ({ props, g }) => {
  const frame = useCurrentFrame(), { fps } = useVideoConfig();
  const look = props.look, k = props.scale, e = props.end, r = (v) => Math.round(v * k), { words: box, wall } = reelAreas(g);
  const RISE = r(24), gap = r(22), up = (j) => spring({ frame: frame - 4 - j * 5, fps, config: { damping: 200 } });
  const show = (j) => ({ opacity: up(j), transform: `translateY(${Math.round((1 - up(j)) * RISE)}px)` });
  const rows = e.contacts || [], rowSize = r(rows.length > 2 ? 36 : 40), rowGap = r(14);
  const rowsH = rows.length ? rows.length * rowSize * 1.2 + (rows.length - 1) * rowGap + gap : 0;
  const room = box.h - RISE - rowsH - r(8) - gap * (e.heading ? 2 : 1);
  const brand = fitText(e.brand, { family: look.display, weight: look.weight, width: box.w, maxLines: 2, maxSize: r(112), minSize: r(44), lineHeight: 1.04, height: e.heading ? room * 0.58 : room });
  const left = room - brand.lines.length * brand.size * 1.04;
  const head = e.heading ? fitText(e.heading, { family: look.display, weight: 500, width: box.w, maxLines: Math.max(1, Math.min(3, Math.floor(left / (r(32) * 1.15)))), maxSize: r(54), minSize: r(32), lineHeight: 1.15, height: left }) : null;
  const used = brand.lines.length * brand.size * 1.04 + r(8) + gap + (head ? head.lines.length * head.size * 1.15 + gap : 0) + rowsH;
  // Below the words, the wall takes whatever height they leave.
  const top = g.wide ? wall.y : Math.round(box.y + used + r(60));
  const tiles = wallTiles({ ...wall, y: top, h: wall.y + wall.h - top }, props.reel.parts.length, shapeOf(props), r(22), props.dir === 'rtl', props.reel.shape === 'desktop' ? 1 : 0.62);
  let j = 0;
  return (
    <>
      {tiles.map((b, i) => {
        const p = spring({ frame: frame - 2 - i * 3, fps, config: { damping: 20, stiffness: 110 } });
        return <Card key={i} props={props} part={props.reel.parts[i]} w={b.w} h={b.h} style={{ left: b.x, top: b.y, opacity: Math.min(1, p * 1.4), transform: `translateY(${Math.round((1 - p) * 90 * k)}px) scale(${(0.92 + 0.08 * p).toFixed(4)})` }} />;
      })}
      <div style={{ position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, direction: props.dir, textAlign: 'start', display: 'flex', flexDirection: 'column', alignItems: 'flex-start',
        justifyContent: g.wide ? 'center' : 'flex-start', gap, paddingBottom: RISE, boxSizing: 'border-box' }}>
        <div data-words="brand" style={{ ...show(j++), color: look.ink, font: `${look.weight} ${brand.size}px/1.04 ${look.display}`, letterSpacing: '-0.02em' }}>{brand.lines.map((l, i) => <div key={i}>{l}</div>)}</div>
        <div style={{ ...show(j++), width: r(120), height: r(8), flex: 'none', borderRadius: 99, background: look.accent }} />
        {head ? <div data-words="heading" style={{ ...show(j++), color: alpha(look.ink, 0.86), font: `500 ${head.size}px/1.15 ${look.display}` }}>{head.lines.map((l, i) => <div key={i}>{l}</div>)}</div> : null}
        {rows.length ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: rowGap, alignItems: 'flex-start', maxWidth: box.w }}>
            {rows.map((c, i) => (
              <div key={i} data-words={c.kind || 'contact'} style={{ ...show(j++), display: 'flex', alignItems: 'center', gap: r(14), color: look.ink, font: `500 ${rowSize}px/1.2 ${look.font}`, maxWidth: box.w }}>
                {ICONS[c.kind] ? <Icon d={ICONS[c.kind]} size={Math.round(rowSize * 0.9)} color={look.accent} /> : null}
                <span dir={c.kind ? 'ltr' : 'auto'} style={{ unicodeBidi: 'isolate', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>{c.text}</span>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </>
  );
};

export const Reel = ({ props, g, list }) => {
  const stage = reelStage(g);
  return (
    <>
      <Backdrop look={props.look} W={g.W} H={g.H} still={!!props.calm} />
      {list.map((s) => {
        const last = s.part === props.reel.parts.length - 1;
        return (
          <Sequence key={s.from} from={s.from} durationInFrames={s.kind === 'part' && !last ? s.frames + WIPE : s.frames} name={s.kind === 'part' ? `site ${s.part + 1}` : s.kind}>
            {s.kind === 'hook' ? <Opening props={props} g={g} scene={s} /> : s.kind === 'part' ? <Part props={props} g={stage} index={s.part} wipes={s.from > 0} last={last} /> : <Closing props={props} g={g} />}
          </Sequence>
        );
      })}
    </>
  );
};
