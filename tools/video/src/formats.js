// Video formats and the areas where words may go (D-066). Shared by the compositions and the Node tool.
//
// 9:16: the area that is clear on TikTok, Instagram and Facebook Reels and YouTube Shorts at once, from their
// ad guides and templates as read on 21 Dec 2026 (no platform publishes one for ordinary posts): 288 px from the
// top, 672 from the bottom, 192 from each side, and 300 from each side below y 840. TikTok's buttons are on the
// right below y 840, and its right-to-left templates put them on the left, so the lower part keeps both sides
// clear whatever the language. WhatsApp Status (720 x 1280) uses the same area, scaled. The other formats'
// margins are this tool's own choice, not a platform's rule.

export const FORMATS = {
  '9x16': { w: 1080, h: 1920, label: 'Reels, TikTok, Shorts, Stories' },
  status: { w: 720, h: 1280, label: 'WhatsApp Status', maxSeconds: 90 },
  '4x5': { w: 1080, h: 1350, label: 'Instagram and Facebook feed' },
  '1x1': { w: 1080, h: 1080, label: 'Square feed' },
  '16x9': { w: 1920, h: 1080, label: 'YouTube, a website' },
};
export const FORMAT_NAMES = Object.keys(FORMATS);
export const VERTICAL_SAFE = { top: 288, bottom: 672, side: 192, lowerFrom: 840, lowerSide: 300 };

/** The area for words: {top, bottom, left, right} in px from each edge, and for tall formats a narrower lower part. */
export function safeArea(format) {
  const f = FORMATS[format];
  if (!f) throw new Error(`Unknown format: ${format}`);
  if (format === '9x16' || format === 'status') {
    const r = (v) => Math.round((v * f.w) / 1080);
    return { top: r(VERTICAL_SAFE.top), bottom: r(VERTICAL_SAFE.bottom), left: r(VERTICAL_SAFE.side), right: r(VERTICAL_SAFE.side), lowerFrom: r(VERTICAL_SAFE.lowerFrom), lowerSide: r(VERTICAL_SAFE.lowerSide) };
  }
  if (format === '16x9') return { top: 80, bottom: 140, left: 120, right: 120, lowerFrom: null, lowerSide: null };
  return { top: 80, bottom: format === '4x5' ? 120 : 100, left: 80, right: 80, lowerFrom: null, lowerSide: null };
}

/** Whether a box {x, y, w, h} lies inside the format's area for words (with `slack` px to spare). */
export function insideSafe(format, box, slack = 0) {
  const f = FORMATS[format], s = safeArea(format);
  const x0 = box.x, x1 = box.x + box.w, y0 = box.y, y1 = box.y + box.h;
  const lowSide = s.lowerFrom != null && y1 > s.lowerFrom + slack ? s.lowerSide : 0;
  const left = Math.max(s.left, lowSide), right = f.w - Math.max(s.right, lowSide);
  return x0 >= left - slack && x1 <= right + slack && y0 >= s.top - slack && y1 <= f.h - s.bottom + slack;
}
