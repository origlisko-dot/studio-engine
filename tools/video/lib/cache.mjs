/** Which photographs to make, given the cache metadata and a check for an available file. */
export function captureDecision(meta, key, need, hasFile) {
  if (!meta || meta.key !== key) return 'all';
  const valid = (dev) => {
    const files = meta.tours?.[dev]?.files;
    if (!Array.isArray(files) || !files.length) return false;
    return [...new Set(files)].every((file) => typeof file === 'string' && file && hasFile(dev, file));
  };
  const phone = !need.phone || (meta.phone >= need.phone && valid('phone'));
  const desktop = !need.desktop || (meta.desktop && valid('desktop'));
  if (!phone || !desktop) return 'all';
  if (need.device && !valid('device')) return 'device';
  if (need.laptop && !(valid('laptop') && Array.isArray(meta.tours.laptop.opening) && meta.tours.laptop.opening.every((file) => typeof file === 'string' && file && hasFile('laptop', file)))) return 'device';
  return 'reuse';
}
