// Component metadata for the composer's params editor, keyed by component key.
// (Metadata only; the preview loads component code lazily through render.js.)
import { components } from '../registry.js';

export const registry = Object.fromEntries(components.map((c) => [c.meta.key, c.meta]));
