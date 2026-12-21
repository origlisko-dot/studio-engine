// The Remotion entry point of the promo videos (D-066): one composition whose size and length follow its props.
import React from 'react';
import { Composition, registerRoot } from 'remotion';
import { FORMATS } from './formats.js';
import { Promo } from './Promo.jsx';
import { FPS, scenes } from './timeline.js';

const calculateMetadata = ({ props }) => {
  const f = FORMATS[props.format];
  if (!f || !props.look) return { width: 1080, height: 1920, durationInFrames: FPS * 3 };
  return { width: f.w, height: f.h, durationInFrames: scenes(props).total };
};

const Root = () => (
  <Composition id="Promo" component={Promo} fps={FPS} width={1080} height={1920} durationInFrames={FPS * 3} defaultProps={{}} calculateMetadata={calculateMetadata} />
);

registerRoot(Root);
