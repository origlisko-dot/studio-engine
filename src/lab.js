// The lab page (index.html): mounts the seven components and wires global controls.
import { components } from './registry.js';
import { initControls } from './controls.js';
import { demoParams } from './i18n.js';

const handles = new Map();
let page, laptop = false; // the device tile shows a phone or a laptop (D-074)
const paramsFor = (key, lang) => (key === 'device3d' && laptop ? { ...demoParams(key, lang, page.report), device: 'laptop', label: lang === 'he' ? 'מחשב נייד בתלת-ממד עם פריסת עמוד לדוגמה' : 'A 3D laptop showing a sample page layout' } : demoParams(key, lang, page.report));

function mountAll(lang) {
  for (const { meta, mount } of components) {
    handles.get(meta.key)?.destroy();
    const slot = document.querySelector(`[data-slot="${meta.key}"]`);
    if (!slot) continue; // not every registry component has a lab tile (form/webgl lives in the catalog)
    try {
      handles.set(meta.key, mount(slot, paramsFor(meta.key, lang)));
    } catch (e) {
      console.error(`lab: failed to mount ${meta.id}`, e);
      slot.textContent = `${meta.id} failed to mount: ${e.message}`;
    }
  }
}

// Components are rebuilt on language change so their strings and direction-aware layout refresh.
page = initControls({ onDir: (lang) => { if (handles.size) mountAll(lang); }, onTheme: () => { if (handles.size) mountAll(page.lang()); } });
mountAll(page.lang());
const swap = document.getElementById('device-swap');
if (swap) swap.addEventListener('click', () => {
  laptop = !laptop; swap.setAttribute('aria-pressed', String(laptop));
  const { mount } = components.find((c) => c.meta.key === 'device3d');
  handles.get('device3d')?.destroy();
  handles.set('device3d', mount(document.querySelector('[data-slot="device3d"]'), paramsFor('device3d', page.lang())));
});
window.studioLab = { handles, remount: () => mountAll(page.lang()) }; // for tests / console debugging
document.documentElement.dataset.ready = 'true';
