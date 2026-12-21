# Promo videos of a site (v0.23, D-066)

A tool beside the composer. It takes a site exported by the composer ("Export site", the ZIP) and makes short promo videos of it for Reels, TikTok, Shorts, Stories, WhatsApp Status, the feed and YouTube. Everything runs on this computer: the site is photographed in a browser here and the videos are rendered here with [Remotion](https://www.remotion.dev). Nothing is uploaded, and no account is needed.

The composer and the sites it exports stay as they are, with no build step and no dependency. Only this tool has a `package.json`.

## What a video shows
Every word, colour, font and picture comes from the site itself. Nothing is written for it.
- **The opening ("headlines in motion"):** a line of the site's own words, word by word, very large, its last word in the site's accent colour; then the site's first screen arrives on a card.
- **The tour:** the site as a visitor sees it, photographed frame by frame while it scrolls, so 3D parts, the scroll film, counters and entrances play as they do on the site. It stops at the site's most telling parts (the opening first, the call to action or contact last, at most 5), each with its own heading beside it. A 3D story is played through, chapter by chapter, with each chapter's title. A part far away is reached by a cross-fade, not a fast scroll.
- **The closing card:** the business's name, the call to action's heading and button, and how to reach it (phone, WhatsApp, the site's address), as the site gives them. A detail the site does not give is left out.

Four styles:
| `--style` | What it is |
|---|---|
| `combined` (default) | The opening, then the tour in a phone, then the closing card |
| `phone` | The tour in a phone, then the closing card |
| `camera` | The computer layout in a browser window that a slow camera moves around, then the closing card |
| `kinetic` | The opening and the closing card only |

Five formats from one set of photographs:
| `--formats` | Size | For |
|---|---|---|
| `9x16` | 1080 x 1920 | Reels, TikTok, Shorts, Stories |
| `status` | 720 x 1280 | WhatsApp Status (up to 90 s) |
| `4x5` | 1080 x 1350 | Instagram and Facebook feed |
| `1x1` | 1080 x 1080 | A square feed |
| `16x9` | 1920 x 1080 | YouTube, a website |

**Words stay where the apps leave them clear.** In 9:16, our words stay 288 px from the top, 672 from the bottom and 192 from each side, and 300 from each side below y 840: the area that TikTok, Reels and Shorts all leave clear, by their ad guides and templates (read on 21 Dec 2026). TikTok's buttons are on the right, and on the left in its right-to-left templates, so both sides are kept clear whatever the language. WhatsApp Status uses the same area, scaled. The other formats' margins are this tool's own choice. While rendering, every frame is measured, and a word of ours outside the area stops the render.

**Sample copy.** A site that still has the composer's sample copy is refused, and the tool names its parts. With `--sample` the videos are made, and every frame says "Sample content" (in the site's language): those are for looking, not for publishing.

## Install (once)
Node.js; it was tested with Node 26 only. In this folder:
```
npm ci
npx playwright-core install chromium-headless-shell
```
`npm ci` installs Remotion, React and Playwright's library at the exact versions in `package-lock.json` (about 240 packages, 220 MB). The second line downloads the browser that photographs the site and renders the videos (Chrome Headless Shell). The tool uses it from Playwright's folder, or the one given with `--browser <path>` or the `FORM_VIDEO_BROWSER` variable. It never downloads a browser by itself.

On a network that inspects secure connections, Node may need the computer's own certificates: `set NODE_OPTIONS=--use-system-ca` (PowerShell: `$env:NODE_OPTIONS='--use-system-ca'`).

## Use
```
node make.mjs path\to\studio-site.zip
node make.mjs path\to\studio-site.zip --style all --formats all
node make.mjs path\to\studio-site.zip --preview --style all
node make.mjs --help
```
- The ZIP from "Export site", or the folder it unpacks to.
- `--preview` renders only a few frames of each video, as pictures, with `preview.html` to see them all: a few times quicker than the videos (timings in `docs/verification.md`). Run it again without `--preview` to make the videos.
- `--stops hero3d,features,cta` chooses the parts the tour stops at (by type or id), `--seconds 3` how long it rests at each, `--hooks 3` makes three versions with different opening lines.
- `--scale 0.5` renders at half the size, for a quick look at the motion.

The photographs are kept: another run of the same export, in any format, uses them again when they hold what its styles need (the camera style needs the computer's too; `--style all` photographs everything once). `--fresh` makes them again. How long it takes on this computer is in `docs/verification.md`.

What it writes, in `out/<site>/` (or `--out`). `<site>` is the ZIP's or the folder's name; every export is called `studio-site.zip`, so for that name it is the site's title instead, and one client's videos do not replace another's:
- `<site>-<style>-<format>.mp4`: H.264, yuv420p, BT.709, 30 fps, no sound track (apps start videos muted);
- `<site>-<style>-<format>.png`: its cover;
- `post.txt`: the site's title, description and address, to paste with the post;
- `video.json`: what was made, sizes and lengths, the stops, and anything the site logged as an error while it was photographed.

**The site belongs to its owner:** get the client's OK before you publish a video of their site.

## Licences and privacy
- **Remotion** is used under its [Free License](https://www.remotion.dev/docs/license): free for individuals and companies of up to 3 people, commercial use included (the owner confirmed the studio is up to 3 people, D-058). From Remotion 5.0 contractors also count, so its licence is read again before any upgrade. The versions are pinned.
- **No licence key is set**, anywhere. With none, Remotion's renderer sends nothing ([its telemetry page](https://www.remotion.dev/docs/telemetry), read on 21 Dec 2026). Remotion's in-browser rendering, which always reports, is not used. Remotion's Studio (`npm run studio`) shows a warning that no licence key is set; do not set one in its settings.
- Remotion ships FFmpeg (GPLv2 or later) for encoding. No Remotion licence covers codec patents.
- The photographs are made with Playwright's library (Apache-2.0) in Chrome Headless Shell.

## How it works
`make.mjs` runs these steps; each file says more.
1. `lib/site.mjs`: reads the ZIP with the composer's own `src/composer/zip.js`, refusing any path that could land outside the site.
2. `lib/serve.mjs`: serves the site on 127.0.0.1 only.
3. `lib/capture.mjs`: opens it on a phone (390 x 844) and a computer screen (1440 x 900), as a visitor with motion on. The page's clock is the tool's (Playwright's clock, and CSS animations held and moved with it), so every frame is 1/30 s of the site's own time however long its photograph takes. Requests to any other host are stopped and reported.
4. `lib/plan.mjs`: chooses the stops, plans the scroll of every frame, and the words over them.
5. `src/`: the Remotion compositions (`Promo.jsx`: `Hook`, `Tour`, `EndCard`), laid out per format by `geometry.js` within `formats.js`'s safe areas.
6. `lib/render.mjs`: renders with Remotion's Node renderer, in one browser for the whole run.

## Tests
```
npm test                              # the parts that need no browser: about a second
$env:FORM_VIDEO_E2E='1'; npm test     # PowerShell; also end to end (minutes). Elsewhere: FORM_VIDEO_E2E=1 npm test
```
The end-to-end test exports the demo template in Hebrew from the composer, checks that its sample copy is refused, then makes three styles in two formats at a quarter of the size and checks each file with Remotion's own ffprobe and FFmpeg: codec, pixel format, colour, frame rate, length, no sound, and the "Sample content" label on the first, middle and last frame. Then a quick look (`--preview`) must reuse the photographs. The `video` job in GitHub Actions runs both, on Linux.

## Not done, and not tested
- How each platform recompresses the videos, and the apps' real buttons over them: the safe area comes from the platforms' published guides.
- Real phones; Safari's and Firefox's rendering of the sites (the photographs are Chromium's).
- Music, a voice-over, captions of speech: the videos are silent.
- Photographs of a site with many or very large photos; sites with more than one page (the tour shows the home page).
