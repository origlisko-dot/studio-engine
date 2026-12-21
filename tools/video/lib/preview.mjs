// The page of a quick look (--preview, D-066): for each video, a few of its frames, rendered as stills instead of
// the whole video. It opens from the output folder in any browser, with nothing to load from elsewhere.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** @param {{site:{title:string}, sample:boolean, videos:{name:string, style:string, format:string, hook:string|null,
 *   seconds:number, width:number, height:number, stills:{file:string, second:number}[]}[]}} summary */
export function previewPage(summary) {
  const videos = summary.videos.map((v) => `
<section aria-labelledby="${esc(v.name)}">
  <h2 id="${esc(v.name)}">${esc(v.name)}</h2>
  <p>${esc(v.style)}, ${esc(v.format)}: ${v.seconds} s${v.hook ? `. Opening line: <q>${esc(v.hook)}</q>` : ''}</p>
  <ul>${v.stills.map((s) => `
    <li><figure><img src="${esc(encodeURIComponent(s.file))}" width="${v.width}" height="${v.height}" alt="${esc(v.name)} at ${s.second} s" loading="lazy"><figcaption>${s.second} s</figcaption></figure></li>`).join('')}
  </ul>
</section>`).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>A quick look: ${esc(summary.site.title || 'promo videos')}</title>
<style>
  body { margin: 0; padding: 24px; background: #151716; color: #eceae4; font: 16px/1.5 system-ui, sans-serif; }
  h1 { font-size: 1.5rem; margin: 0 0 4px; } h2 { font-size: 1.1rem; margin: 32px 0 0; } p { margin: 4px 0 12px; color: #b9b7b0; }
  .note { color: #ffd84d; }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 12px; }
  figure { margin: 0; } img { display: block; height: 360px; width: auto; border-radius: 6px; background: #000; }
  figcaption { font-size: .85rem; color: #b9b7b0; padding-top: 4px; }
</style>
</head>
<body>
<h1>A quick look: ${esc(summary.site.title || '')}</h1>
<p>A few frames of each video, made without rendering the videos. Run the tool again without --preview to make them.</p>
${summary.sample ? '<p class="note">The site still has sample content, and every frame says so: these videos are not for publishing.</p>' : ''}
${videos}
</body>
</html>
`;
}
