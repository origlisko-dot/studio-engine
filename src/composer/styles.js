// Visual styles of composed sites (v0.12, D-044). A style changes type, spacing, shapes and colours
// through CSS (`.cx-site[data-style=…]` in site.css); the theme (dark or light) and the accent still apply.
//   studio    — the original look: grotesk type, monospace details, dark first.
//   editorial — serif headlines (Frank Ruhl Libre) with Assistant text, paper tones, hairlines, more space.
//   friendly  — Rubik throughout, warm surfaces, rounded cards and pill buttons, larger touch targets.

export const STYLES = ['studio', 'editorial', 'friendly'];
export const styleOf = (site) => (STYLES.includes(site && site.style) ? site.style : 'studio');

/** Fonts each style uses: files in vendor/fonts/ (SIL Open Font License 1.1). The first is preloaded. */
export const STYLE_FONTS = { studio: [], editorial: ['frank-ruhl-libre', 'assistant'], friendly: ['rubik'] };

/** Page background per style and theme (must match site.css): the accent's text colours are worked out against it. */
export const STYLE_BG = {
  studio: { dark: '#111312', light: '#f2f0ea' },
  editorial: { dark: '#16140f', light: '#f5f1e8' },
  friendly: { dark: '#141a24', light: '#fbf8f3' },
};
export const styleBg = (site) => STYLE_BG[styleOf(site)][site && site.theme === 'light' ? 'light' : 'dark'];
