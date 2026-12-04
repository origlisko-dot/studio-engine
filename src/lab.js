// The lab page (index.html): mounts the seven components and wires global controls.
import { components } from './registry.js';
import { initControls } from './controls.js';
import { demoParams } from './i18n.js';

const handles = new Map();
let page;

function mountAll(lang) {
  for (const { meta, mount } of components) {
    handles.get(meta.key)?.destroy();
    const slot = document.querySelector(`[data-slot="${meta.key}"]`);
    if (!slot) continue; // not every registry component has a lab tile (form/webgl lives in the catalog)
    try {
      handles.set(meta.key, mount(slot, demoParams(meta.key, lang, page.report)));
    } catch (e) {
      console.error(`lab: failed to mount ${meta.id}`, e);
      slot.textContent = `${meta.id} failed to mount: ${e.message}`;
    }
  }
}

// Components are rebuilt on language change so their strings and direction-aware layout refresh.
page = initControls({ onDir: (lang) => { if (handles.size) mountAll(lang); }, onTheme: () => { if (handles.size) mountAll(page.lang()); } });
mountAll(page.lang());
window.studioLab = { handles, remount: () => mountAll(page.lang()) }; // for tests / console debugging
document.documentElement.dataset.ready = 'true';
