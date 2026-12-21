// The Remotion entry point of the promo videos (D-066). Each video is a composition of Promo whose size and length
// follow its props, named by them (props.id, videoList() in lib/props.mjs):
// - make.mjs renders one at a time, each with its own props;
// - `make.mjs --studio` opens Remotion's Studio with every video of the site as its props ({videos}): there each is
//   a composition, in a folder per style, and the Studio's Render dialog starts with make.mjs's settings and file
//   name. A render the Studio starts gets that one video's props, so it finds the same composition.
// With no props (`remotion studio` run by hand) there is one, "Promo", which says where its props come from.
import React from 'react';
import { Composition, Folder, getInputProps, registerRoot } from 'remotion';
import { FORMATS } from './formats.js';
import { Promo } from './Promo.jsx';
import { FPS, scenes, STYLES } from './timeline.js';

const calculateMetadata = ({ props }) => {
  const f = FORMATS[props.format];
  if (!f || !props.look) return { width: 1080, height: 1920, durationInFrames: FPS * 3 };
  return {
    width: f.w, height: f.h, durationInFrames: scenes(props).total,
    // What make.mjs renders (lib/render.mjs), as the Studio's Render dialog starts; and the file make.mjs would write.
    defaultCodec: 'h264', defaultPixelFormat: 'yuv420p', defaultVideoImageFormat: 'jpeg',
    ...(props.outName ? { defaultOutName: props.outName } : {}),
  };
};

const one = (id, props) => (
  <Composition key={id} id={id} component={Promo} fps={FPS} width={1080} height={1920} durationInFrames={FPS * 3} defaultProps={props} calculateMetadata={calculateMetadata} />
);

const Root = () => {
  const input = getInputProps();
  if (Array.isArray(input.videos) && input.videos.length) {
    return (
      <>
        {STYLES.filter((s) => input.videos.some((v) => v.style === s)).map((s) => (
          <Folder key={s} name={s}>{input.videos.filter((v) => v.style === s).map((v) => one(v.id, v.props))}</Folder>
        ))}
      </>
    );
  }
  if (typeof input.id === 'string' && input.look) return one(input.id, input);
  return one('Promo', {});
};

registerRoot(Root);
