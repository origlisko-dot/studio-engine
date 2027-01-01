// Photographs the exported site frame by frame, as a visitor sees it while scrolling (D-066). The page's own time
// is the tool's: timers, requestAnimationFrame and performance.now follow Playwright's clock, and CSS and Web
// Animations are held and moved with it. So every 3D part, counter and entrance plays at the video's pace, 1/30 s
// per frame, however long each photograph takes, and the same site gives the same frames.
import { chromium } from 'playwright-core';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { DEVICE_SHOT } from '../src/geometry.js';
import { FPS } from '../src/timeline.js';
import { BROWSER_ARGS } from './browser.mjs';

export const DEVICES = {
  phone: { name: 'phone', w: 390, h: 844, dpr: 2, mobile: true },
  desktop: { name: 'desktop', w: 1440, h: 900, dpr: 1.25, mobile: false },
};
const READY = "document.documentElement.dataset.ready === 'true'";
const SETTLE_MS = 30; // real time for the browser to lay out a scroll and tell its observers, before a frame

export const launch = (executablePath) => chromium.launch({ executablePath, args: BROWSER_ARGS });

// Everything the videos take from the page: its parts and where they are, its colours and fonts, its words for the
// opening and the closing card, and the text of each part for the sample check.
function readPage() {
  const clean = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  // The words as a screen reader has them: not what is hidden from it (a heading's split copy while it enters, a
  // button's arrow), and a space where one block ends and the next begins.
  const said = (el) => {
    let out = '';
    const walk = (n) => {
      if (n.nodeType === Node.TEXT_NODE) { out += n.data; return; }
      if (n.nodeType !== Node.ELEMENT_NODE || n.getAttribute('aria-hidden') === 'true' || /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT)$/.test(n.tagName)) return;
      const block = n.tagName === 'BR' || getComputedStyle(n).display !== 'inline';
      if (block) out += ' ';
      for (const c of n.childNodes) walk(c);
      if (block) out += ' ';
    };
    if (el) walk(el);
    return clean(out);
  };
  const site = document.querySelector('#site') || document.body;
  const cs = getComputedStyle(site);
  const opaque = (c) => c && c !== 'transparent' && !/^rgba\(.*,\s*0\)$/.test(c);
  const bg = [cs.backgroundColor, getComputedStyle(document.body).backgroundColor, getComputedStyle(document.documentElement).backgroundColor].find(opaque) || 'rgb(17, 19, 18)';
  const sections = [...site.querySelectorAll('.cx-sec')].map((s, index) => {
    const r = s.getBoundingClientRect(), hd = s.querySelector('h1, h2, h3'), story = s.querySelector('[data-chapters]');
    return {
      index, uid: s.dataset.uid || `#${index}`, type: s.dataset.type || '', top: Math.round(r.top + scrollY), height: Math.round(r.height),
      heading: said(hd), text: said(s).slice(0, 600),
      chapters: story ? Number(story.dataset.chapters) || 0 : 0, ...(s.hasAttribute('data-hero') ? { hero: true } : {}), sticky: ['sticky', 'fixed'].includes(getComputedStyle(s).position),
    };
  });
  const head = sections.find((s) => s.type === 'header' && s.sticky);
  const h1 = site.querySelector('h1'), hs = h1 ? getComputedStyle(h1) : cs;
  const accent = cs.getPropertyValue('--fe-accent').trim() || cs.getPropertyValue('--accent').trim();
  const families = new Set([cs.fontFamily, hs.fontFamily].flatMap((f) => f.split(',').map((x) => x.trim().replace(/^["']|["']$/g, '').toLowerCase())));
  const fonts = [];
  for (const sheet of document.styleSheets) {
    let rules = [];
    try { rules = [...sheet.cssRules]; } catch { continue; }
    for (const rule of rules) {
      if (!(rule instanceof CSSFontFaceRule)) continue;
      const family = rule.style.getPropertyValue('font-family').trim().replace(/^["']|["']$/g, '');
      const m = /url\(\s*["']?([^"')]+)["']?\s*\)/.exec(rule.style.getPropertyValue('src'));
      if (m && families.has(family.toLowerCase())) fonts.push({ family, url: new URL(m[1], sheet.href || location.href).href, weight: rule.style.getPropertyValue('font-weight') || 'normal', style: rule.style.getPropertyValue('font-style') || 'normal' });
    }
  }
  const number = (a) => (a ? said(a.querySelector('span[dir=ltr]') || a) : '');
  const cta = sections.filter((s) => s.type === 'cta').pop();
  const ctaEl = cta ? site.querySelector(`.cx-sec[data-uid="${CSS.escape(cta.uid)}"]`) : null;
  const button = ctaEl ? ctaEl.querySelector('.cx-slot button, .cx-slot a') : null;
  return {
    device: { height: document.documentElement.scrollHeight, header: head ? head.height : 0, sections },
    look: {
      bg, ink: cs.color, accent, font: cs.fontFamily, display: hs.fontFamily, weight: Number(hs.fontWeight) || 700,
      dir: document.documentElement.dir === 'rtl' ? 'rtl' : 'ltr', lang: document.documentElement.lang || 'en', h1: said(h1),
    },
    fonts,
    title: document.title,
    description: clean((document.querySelector('meta[name=description]') || {}).content),
    end: {
      brand: said(site.querySelector('.cx-brand')),
      heading: cta ? cta.heading : '', button: said(button),
      phone: number(site.querySelector('a[href^="tel:"]')), whatsapp: number(site.querySelector('a[href^="https://wa.me/"]')),
    },
  };
}

/**
 * Open the site on a device, as a visitor would, then scroll it once from top to bottom (photos load, 3D parts
 * start) and back. Returns the page, what was read from it, and anything that went wrong on it.
 */
export async function openPage(browser, url, deviceName) {
  const d = DEVICES[deviceName];
  const ctx = await browser.newContext({ viewport: { width: d.w, height: d.h }, deviceScaleFactor: d.dpr, isMobile: d.mobile, hasTouch: d.mobile, reducedMotion: 'no-preference', serviceWorkers: 'block' });
  const problems = [];
  const origin = new URL(url).origin;
  // The site is photographed from this computer only: a request anywhere else is stopped, and reported.
  await ctx.route('**/*', (route) => {
    const u = route.request().url();
    return u.startsWith(`${origin}/`) || u.startsWith('data:') || u.startsWith('blob:') ? route.continue() : route.abort('blockedbyclient');
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
  page.on('requestfailed', (r) => { const f = (r.failure() || {}).errorText || ''; if (!f.includes('ERR_ABORTED')) problems.push(`request failed: ${r.url()} (${f})`); });
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`HTTP ${r.status()}: ${r.url()}`); });
  await page.clock.install();
  await page.goto(url, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(READY, null, { timeout: 120000 });
  await page.evaluate(() => document.fonts.ready.then(() => true));
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < height; y += Math.round(d.h * 0.8)) {
    await page.evaluate((v) => window.scrollTo({ top: v, behavior: 'instant' }), y);
    await page.waitForTimeout(150);
  }
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(800);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete), null, { timeout: 30000 }).catch(() => problems.push('some photos had not loaded after 30 s'));
  const info = await page.evaluate(readPage);
  return { ctx, page, problems, info, device: { ...d, ...info.device } };
}

/**
 * Photograph the tour: one JPEG per frame of `plan` (tourPlan()), into `dir`. A frame the same as the one before is
 * not written again. Also reads, per frame, the chapter of a 3D story on screen.
 * @returns {Promise<{files:string[], chapters:(null|{index:number, title:string})[]}>}  files: names in `dir`, per frame
 */
export async function shootTour(session, plan, dir, { onFrame = () => {}, start = 0, keep = false } = {}) {
  const { page, ctx } = session;
  // `keep` and `start`: a later page of one tour (D-078) adds its frames to the same folder.
  if (!keep) await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  // CSS and Web Animations: held still in real time, and moved with the page's clock below.
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Animation.enable');
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
  await page.evaluate(() => {
    const start = new Map();
    window.__formStep = () => {
      const now = performance.now();
      for (const a of document.getAnimations()) {
        if (a.timeline !== document.timeline) continue; // driven by the scroll: it follows the scroll by itself
        if (!start.has(a)) start.set(a, now - (a.currentTime || 0));
        a.currentTime = now - start.get(a);
      }
    };
    window.__formChapter = () => {
      const st = [...document.querySelectorAll('[data-chapters]')].find((e) => { const r = e.getBoundingClientRect(); return r.top < innerHeight / 2 && r.bottom > innerHeight / 2; });
      if (!st || st.dataset.chapter == null) return null;
      const card = st.querySelector('[data-active] .fe-story3d__title');
      return { index: Number(st.dataset.chapter), title: card ? card.textContent.replace(/\s+/g, ' ').trim() : '' };
    };
  });
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
  const files = [], chapters = [];
  let last = null, lastName = '';
  for (let k = 0; k < plan.frames.length; k++) {
    const { y, scrub } = plan.frames[k];
    await page.evaluate((v) => { window.scrollTo({ top: v, behavior: 'instant' }); window.dispatchEvent(new Event('scroll')); }, y);
    await page.waitForTimeout(SETTLE_MS);
    await page.clock.runFor(Math.round(((k + 1) * 1000) / FPS) - Math.round((k * 1000) / FPS));
    await page.evaluate(() => window.__formStep());
    chapters.push(scrub ? await page.evaluate(() => window.__formChapter()) : null);
    // One photograph once took more than Playwright's default 30 s on a busy CI runner (the merge of #31, 22 Dec
    // 2026), and stopped the whole run; the page's other waits here get 120 s, so a photograph does too.
    const shot = await page.screenshot({ type: 'jpeg', quality: 88, timeout: 120000 });
    if (last && shot.equals(last)) files.push(lastName);
    else {
      lastName = `${String(start + k).padStart(5, '0')}.jpg`;
      await writeFile(join(dir, lastName), shot);
      files.push(lastName);
      last = shot;
    }
    onFrame(k + 1, plan.frames.length);
  }
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 }).catch(() => {});
  await cdp.detach().catch(() => {});
  return { files, chapters };
}

/**
 * Photograph the 3D phone (D-068): one transparent PNG per frame into `dir`, the phone's screen showing
 * `screens[k]` ({screen, from, fade}, deviceScreens()) and the phone at `yaw[k]`, on `pageUrl` (device.html,
 * which mounts form/device3d and draws on demand: no clock, nothing animates by itself). A frame the same as
 * the one before is not written again.
 */
export async function shootDevice(browser, pageUrl, yaw, screens, dir, { onFrame = () => {}, shot: size = DEVICE_SHOT, query = '' } = {}) {
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: size.w, height: size.h }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const problems = [], origin = new URL(pageUrl).origin;
  try {
    await ctx.route('**/*', (route) => {
      const u = route.request().url();
      return u.startsWith(`${origin}/`) || u.startsWith('data:') || u.startsWith('blob:') ? route.continue() : route.abort('blockedbyclient');
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
    page.on('requestfailed', (r) => { const f = (r.failure() || {}).errorText || ''; if (!f.includes('ERR_ABORTED')) problems.push(`request failed: ${r.url()} (${f})`); });
    page.on('response', (r) => { if (r.status() >= 400) problems.push(`HTTP ${r.status()}: ${r.url()}`); });
    await page.goto(`${pageUrl}?fill=${size.fill}${query}`, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction("document.documentElement.dataset.ready === 'true' && window.__formDevice", null, { timeout: 120000 });
    const files = [];
    let last = null, lastName = '';
    for (let k = 0; k < yaw.length; k++) {
      await page.evaluate((step) => window.__formDevice.step(step), { ...screens[k], yaw: yaw[k] });
      const shot = await page.screenshot({ type: 'png', omitBackground: true, timeout: 120000 });
      if (last && shot.equals(last)) files.push(lastName);
      else {
        lastName = `${String(k).padStart(5, '0')}.png`;
        await writeFile(join(dir, lastName), shot);
        files.push(lastName);
        last = shot;
      }
      onFrame(k + 1, yaw.length);
    }
    return { files, problems };
  } finally {
    await ctx.close();
  }
}

/** The site's first screen only, for a video that has no tour (headlines in motion). */
export const firstScreen = (session, dir) => shootTour(session, { frames: [{ y: 0, stop: 0 }] }, dir);
