// The closing card (D-066): the business's name and its call to action, and how to reach it, all from the site
// itself (its header, its call-to-action part, the phone and WhatsApp links on the page, its address). A detail
// the site does not give is left out, never filled in.
import React from 'react';
import { spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { alpha, inkOn } from './color.js';
import { fitText } from './parts.jsx';

export const ICONS = {
  mail: 'M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 4-8 5-8-5V6l8 5 8-5v2z',
  phone: 'M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z',
  chat: 'M12 3C6.9 3 3 6.6 3 11c0 2.2 1 4.2 2.6 5.6L5 21l4.4-2.2c.8.2 1.7.3 2.6.3 5.1 0 9-3.6 9-8s-3.9-8-9-8z',
  link: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm6.9 6h-2.9a15.7 15.7 0 0 0-1.4-3.6A8 8 0 0 1 18.9 8zM12 4c.8 1.2 1.5 2.5 1.9 4h-3.8c.4-1.5 1.1-2.8 1.9-4zM4.3 14a8 8 0 0 1 0-4h3.4a16.5 16.5 0 0 0 0 4zm.8 2h2.9c.3 1.3.8 2.5 1.4 3.6A8 8 0 0 1 5.1 16zM8 8H5.1a8 8 0 0 1 4.3-3.6C8.8 5.5 8.3 6.7 8 8zm4 12c-.8-1.2-1.5-2.5-1.9-4h3.8c-.4 1.5-1.1 2.8-1.9 4zm2.3-6H9.7a14.7 14.7 0 0 1 0-4h4.6a14.7 14.7 0 0 1 0 4zm.3 5.6c.6-1.1 1.1-2.3 1.4-3.6h2.9a8 8 0 0 1-4.3 3.6zm1.7-5.6a16.5 16.5 0 0 0 0-4h3.4a8 8 0 0 1 0 4z',
};
export const Icon = ({ d, size, color }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flex: 'none' }}><path d={d} fill={color} /></svg>
);

export const EndCard = ({ props, g }) => {
  const frame = useCurrentFrame(), { fps } = useVideoConfig();
  const look = props.look, k = props.scale, e = props.end || {};
  // Each item rises RISE into place; the boxes keep that much free below their last item, inside the safe area.
  const RISE = Math.round(28 * k);
  const up = (j) => spring({ frame: frame - 4 - j * 5, fps, config: { damping: 200 } });
  const show = (j) => ({ opacity: up(j), transform: `translateY(${Math.round((1 - up(j)) * RISE)}px)` });
  const top = g.end[0], low = g.end[1] || null;
  // In the wide format the card is centred, in a measure narrower than the frame.
  const align = g.wide ? 'center' : 'flex-start', textAlign = g.wide ? 'center' : 'start';
  const measure = g.wide ? Math.min(top.w, Math.round(1200 * k)) : top.w;
  const brandText = e.brand || props.title || '';
  // What the name and the heading may fill: the box less what is kept free below, the two gaps and the line between.
  const fixed = 2 * Math.round(28 * k) + Math.round(8 * k);
  const room = (low ? top.h - RISE - Math.round(16 * k) : (top.h - RISE) * 0.55) - fixed;
  const brand = brandText ? fitText(brandText, { family: look.display, weight: look.weight, width: measure, maxLines: 2, maxSize: Math.round(112 * k), minSize: Math.round(44 * k), lineHeight: 1.04, height: room * 0.5 }) : null;
  const head = e.heading ? fitText(e.heading, { family: look.display, weight: look.weight, width: measure, maxLines: 3, maxSize: Math.round(60 * k), minSize: Math.round(40 * k), lineHeight: 1.12, height: room * 0.5 }) : null;
  const rows = [e.phone ? ['phone', e.phone] : null, e.whatsapp && e.whatsapp !== e.phone ? ['chat', e.whatsapp] : null, e.url ? ['link', e.url] : null].filter(Boolean);
  if (e.whatsapp && e.whatsapp === e.phone) rows[0] = ['chat', e.phone];
  const rowSize = Math.round(44 * k), lowBox = low || { ...top, w: measure };
  let j = 0;
  const upper = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: Math.round(28 * k), alignItems: align, textAlign }}>
      {brand ? <div data-words="brand" style={{ ...show(j++), color: look.ink, font: `${look.weight} ${brand.size}px/1.04 ${look.display}`, letterSpacing: '-0.02em' }}>{brand.lines.map((l, i) => <div key={i}>{l}</div>)}</div> : null}
      <div style={{ ...show(j++), width: Math.round(120 * k), height: Math.round(8 * k), borderRadius: 99, background: look.accent }} />
      {head ? <div data-words="heading" style={{ ...show(j++), color: alpha(look.ink, 0.88), font: `${look.weight} ${head.size}px/1.12 ${look.display}` }}>{head.lines.map((l, i) => <div key={i}>{l}</div>)}</div> : null}
    </div>
  );
  const lower = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: Math.round(22 * k), alignItems: align }}>
      {e.button ? (
        <div data-words="button" style={{ ...show(j++), background: look.accent, color: inkOn(look.accent), font: `700 ${Math.round(40 * k)}px/1.1 ${look.font}`, padding: `${Math.round(18 * k)}px ${Math.round(34 * k)}px`, borderRadius: 999, maxWidth: lowBox.w, boxSizing: 'border-box', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{e.button}</div>
      ) : null}
      {rows.map(([icon, text]) => (
        <div key={icon} data-words={icon} style={{ ...show(j++), display: 'flex', alignItems: 'center', gap: Math.round(16 * k), color: look.ink, font: `600 ${rowSize}px/1.15 ${look.font}`, maxWidth: lowBox.w }}>
          <Icon d={ICONS[icon]} size={Math.round(rowSize * 0.9)} color={look.accent} />
          <span dir="ltr" style={{ unicodeBidi: 'isolate', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>{text}</span>
        </div>
      ))}
    </div>
  );
  if (low) {
    return (
      <>
        <div style={{ position: 'absolute', left: top.x, top: top.y, width: top.w, height: top.h, direction: props.dir, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', paddingBottom: RISE + Math.round(16 * k), boxSizing: 'border-box' }}>{upper}</div>
        <div style={{ position: 'absolute', left: low.x, top: low.y, width: low.w, height: low.h, direction: props.dir }}>{lower}</div>
      </>
    );
  }
  return (
    <div style={{ position: 'absolute', left: top.x, top: top.y, width: top.w, height: top.h, direction: props.dir, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: align, gap: Math.round(44 * k), paddingBottom: RISE, boxSizing: 'border-box' }}>
      {upper}
      {lower}
    </div>
  );
};
