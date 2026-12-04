// Page-level controls shared by index.html and catalog.html:
// palette, motion speed, reduced motion, LTR/RTL toggle, i18n and "Copy ID".
import { motion } from './core.js';
import { t, LANGS } from './i18n.js';

/**
 * @param {{onDir?: (lang:'en'|'he', dir:'ltr'|'rtl') => void, onTheme?: (theme:'dark'|'light') => void}} [opts]
 * @returns {{report:(msg:string)=>void, lang:()=>('en'|'he'), setDir:(dir:'ltr'|'rtl')=>void}}
 */
export function initControls({ onDir, onTheme } = {}) {
  const root = document.documentElement;
  const $ = (id) => document.getElementById(id);
  const qs = new URLSearchParams(location.search);
  let dir = qs.get('dir') === 'rtl' ? 'rtl' : 'ltr';
  let theme = qs.get('theme') === 'light' ? 'light' : 'dark';
  const lang = () => LANGS[dir];
  const report = (msg) => { const s = $('status'); if (s) s.textContent = msg; };

  function applyI18n() {
    const l = lang();
    document.querySelectorAll('[data-i18n]').forEach((n) => { n.textContent = t(l, n.dataset.i18n); });
    document.querySelectorAll('[data-i18n-aria]').forEach((n) => n.setAttribute('aria-label', t(l, n.dataset.i18nAria)));
    if (root.dataset.titleKey) document.title = t(l, root.dataset.titleKey);
    const btn = $('dir');
    if (btn) { btn.textContent = t(l, dir === 'rtl' ? 'toolbar.dirBack' : 'toolbar.dir'); btn.setAttribute('aria-pressed', String(dir === 'rtl')); }
    const tb = $('theme');
    if (tb) { tb.textContent = t(l, theme === 'light' ? 'toolbar.themeBack' : 'toolbar.theme'); tb.setAttribute('aria-pressed', String(theme === 'light')); }
    updateMotionState();
  }
  function updateMotionState() {
    const r = $('reduce'), m = $('motionstate');
    if (r) r.setAttribute('aria-pressed', String(motion.reduced));
    if (m) m.textContent = t(lang(), motion.reduced ? 'toolbar.reduced' : 'toolbar.live');
  }
  function setDir(next) {
    dir = next;
    root.dir = dir; root.lang = lang();
    applyI18n();
    if (onDir) onDir(lang(), dir);
  }

  // Global controls
  const palette = $('palette'), speed = $('speed'), reduce = $('reduce'), dirBtn = $('dir'), themeBtn = $('theme');
  const applyTheme = () => { root.dataset.theme = theme; root.style.colorScheme = theme; applyI18n(); };
  if (themeBtn) themeBtn.addEventListener('click', () => { theme = theme === 'light' ? 'dark' : 'light'; applyTheme(); if (onTheme) onTheme(theme); });
  if (palette) palette.addEventListener('change', (e) => root.style.setProperty('--accent', e.target.value));
  if (speed) speed.addEventListener('input', (e) => root.style.setProperty('--speed', e.target.value / 100 + 's'));
  if (reduce) reduce.addEventListener('click', () => motion.set(!motion.reduced));
  if (dirBtn) dirBtn.addEventListener('click', () => setDir(dir === 'rtl' ? 'ltr' : 'rtl'));
  motion.subscribe(updateMotionState);
  motion.set(motion.reduced); // sync the html.reduced class with the initial state

  // Copy ID (clipboard needs HTTPS or localhost; otherwise the ID is just shown)
  document.addEventListener('click', async (e) => {
    const b = e.target.closest && e.target.closest('[data-copy-id]');
    if (!b) return;
    const id = b.dataset.copyId;
    try { await navigator.clipboard.writeText(id); report(t(lang(), 'copied') + id); } catch { report(t(lang(), 'idShown') + id); }
  });


  root.dir = dir; root.lang = lang();
  applyTheme();
  return { report, lang, setDir, theme: () => theme };
}
