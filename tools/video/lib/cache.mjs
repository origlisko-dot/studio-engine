/** Which photographs to make, given the cache metadata and a check for an available file. */
export function captureDecision(meta, key, need, hasFile) {
  if (!meta || meta.key !== key) return 'all';
  const valid = (dev, all = false) => {
    const files = meta.tours?.[dev]?.files;
    if (!Array.isArray(files) || !files.length) return false;
    const check = all ? new Set(files) : [files[0], files.at(-1)];
    return [...check].every((file) => typeof file === 'string' && file && hasFile(dev, file));
  };
  const phone = !need.phone || (meta.phone >= need.phone && valid('phone'));
  const desktop = !need.desktop || (meta.desktop && valid('desktop'));
  if (!phone || !desktop) return 'all';
  if (need.device && !valid('device', true)) return 'device';
  return 'reuse';
}
