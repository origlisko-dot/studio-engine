// A stop's words: its number and its own heading, fitted to the words box with the site's display font (D-066).
import React from 'react';
import { fitText } from './parts.jsx';

const pad = (n) => String(n).padStart(2, '0');

/**
 * Where a caption's heading goes and how large: the number's size and the gap under it, the fitted lines, and the
 * top of the heading's first line (the caption is centred in its box in the wide format). The opening uses it to
 * hand its words over to the first caption.
 */
export function captionLayout(props, box, text, count, center) {
  const look = props.look, k = props.scale;
  const label = Math.round(30 * k), gap = count > 1 ? label + Math.round(label * 0.6) : 0;
  const fit = fitText(text, { family: look.display, weight: look.weight, width: box.w, maxLines: 3, maxSize: Math.round(84 * k), minSize: Math.round(44 * k),
    height: box.h - label * 1.8, lineHeight: 1.08 });
  const height = gap + fit.lines.length * fit.size * 1.08;
  const top = center ? box.y + (box.h - height) / 2 : box.y;
  return { label, gap, fit, headingTop: top + gap };
}

/** `tag`: the name of the page the stop is on, in a tour of several pages (D-078). */
export const Caption = ({ props, box, text, index, count, appear, center = false, tag = '' }) => {
  const look = props.look, k = props.scale;
  const { label, fit } = captionLayout(props, box, text, tag ? 2 : count, center);
  return (
    <div style={{ position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, display: 'flex', flexDirection: 'column', justifyContent: center ? 'center' : 'flex-start' }}>
      <div data-words="caption" style={{ direction: props.dir, textAlign: 'start', opacity: appear, transform: `translateY(${Math.round((1 - appear) * 24 * k)}px)` }}>
        {tag ? (
          <div style={{ color: look.accent, font: `600 ${label}px/1.2 ${look.font}`, marginTop: -Math.round(label * 0.1), marginBottom: Math.round(label * 0.5), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {count > 1 ? <><span dir="ltr" style={{ unicodeBidi: 'isolate', letterSpacing: '0.08em' }}>{pad(index + 1)} / {pad(count)}</span>{'  ·  '}</> : null}
            <bdi>{tag}</bdi>
          </div>
        ) : count > 1 ? (
          <div style={{ color: look.accent, font: `600 ${label}px/1 ${look.font}`, letterSpacing: '0.08em', marginBottom: Math.round(label * 0.6) }}>
            <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{pad(index + 1)} / {pad(count)}</span>
          </div>
        ) : null}
        <div style={{ color: look.ink, font: `${look.weight} ${fit.size}px/1.08 ${look.display}`, letterSpacing: '-0.015em' }}>
          {fit.lines.map((l, i) => <div key={i}>{l}</div>)}
        </div>
      </div>
    </div>
  );
};
