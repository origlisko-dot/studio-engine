// A promo video of a site (D-066): an opening line, a tour of the site and a closing card, in the site's own
// colours, fonts and words, laid out for one format. Its props come from make.mjs (videoList() in lib/props.mjs).
import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';
import { EndCard } from './EndCard.jsx';
import { FORMATS } from './formats.js';
import { geometry } from './geometry.js';
import { Hook } from './Hook.jsx';
import { Backdrop, SafeCheck, SampleTag, useFonts } from './parts.jsx';
import { ON_DEVICE, scenes, wordsOf } from './timeline.js';
import { Device } from './Device.jsx';
import { Tour } from './Tour.jsx';
import { Product } from './Product.jsx';
import { Reel } from './Reel.jsx';

export const Promo = (props) => {
  useFonts(props.look && props.look.fonts);
  if (!props.look || !FORMATS[props.format]) {
    return (
      <AbsoluteFill style={{ background: '#111312', color: '#f3f1ea', font: '500 44px/1.4 sans-serif', padding: 120, justifyContent: 'center' }}>
        Nothing to show yet: make.mjs photographs a site and gives the videos their props. To see them here, start the Studio with: node make.mjs path\to\studio-site.zip --studio
      </AbsoluteFill>
    );
  }
  const { w: W, h: H } = FORMATS[props.format];
  const p = { ...props, scale: Math.min(W, H) / 1080 };
  const g = geometry(p.format, p.dir, { sample: p.sample });
  const list = scenes(p).scenes;
  if (p.reel) {
    return (
      <AbsoluteFill data-promo-root style={{ overflow: 'hidden' }}>
        <Reel props={p} g={g} list={list} />
        {p.sample ? <SampleTag props={p} /> : null}
        <SafeCheck format={p.format} />
      </AbsoluteFill>
    );
  }
  const phoneTour = !p.product && !!(p.tour && (p.tour.device === 'phone' || ON_DEVICE.includes(p.tour.device)));
  // The tour's first words, when they are the opening's own line: the opening hands its line over to them.
  const first = phoneTour && p.hook && p.tour.words[0];
  const handoff = first && first.from === 0 && wordsOf(first.text).join(' ') === wordsOf(p.hook.text).join(' ') ? first : null;
  return (
    <AbsoluteFill data-promo-root style={{ overflow: 'hidden' }}>
      <Backdrop look={p.look} W={W} H={H} still={!!p.calm} />
      {list.map((s) => (
        <Sequence key={s.kind} from={s.from} durationInFrames={s.frames} name={s.kind}>
          {s.kind === 'hook' ? <Hook props={p} g={g} scene={s} toPhone={phoneTour} handoff={handoff} />
            : s.kind === 'product' ? <Product props={p} g={g} afterHook={!!p.hook} />
            : s.kind === 'tour' ? (ON_DEVICE.includes(p.tour.device)
              ? <Device props={p} g={g} afterHook={!!p.hook && phoneTour} handoff={handoff} />
              : <Tour props={p} g={g} afterHook={!!p.hook && phoneTour} handoff={handoff} />)
            : <EndCard props={p} g={g} />}
        </Sequence>
      ))}
      {p.sample ? <SampleTag props={p} /> : null}
      <SafeCheck format={p.format} />
    </AbsoluteFill>
  );
};
