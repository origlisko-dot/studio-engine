// Component registry. The single list of components; the lab, the catalog and the
// tests all read from here. Add a component by creating src/components/<key>.js
// (exporting `meta` and `mount`) and adding it below.
import * as webgl from './components/webgl.js';
import * as magnet from './components/magnet.js';
import * as morph from './components/morph.js';
import * as material from './components/material.js';
import * as type from './components/type.js';
import * as scroll from './components/scroll.js';
import * as field from './components/field.js';

/** @type {{meta: import('./core.js').ComponentMeta, mount: (el: HTMLElement, params?: Object) => import('./core.js').ComponentHandle}[]} */
export const components = [webgl, magnet, morph, material, type, scroll, field];

export const byKey = Object.fromEntries(components.map((c) => [c.meta.key, c]));
export const byId = Object.fromEntries(components.map((c) => [c.meta.id, c]));
export const VERSION = '0.2.0';
