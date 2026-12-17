"""Build the self-hosted web fonts (D-044).

Downloads variable fonts from the google/fonts repository (each under the SIL Open Font License 1.1),
keeps only the characters the sites need (Hebrew, Latin, punctuation, the shekel sign) and writes
WOFF2 files plus each font's licence to vendor/fonts/. vendor/fonts/SOURCES.md records the source
URL and git blob of every file, so a rebuild can be checked against the original.

    pip install fonttools brotli
    python tools/fonts.py
"""
import hashlib
import io
import sys
import urllib.parse
import urllib.request
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'vendor' / 'fonts'
# output name: (directory in google/fonts/ofl, file, CSS family)
FONTS = {
    'frank-ruhl-libre': ('frankruhllibre', 'FrankRuhlLibre[wght].ttf', 'Frank Ruhl Libre'),
    'assistant': ('assistant', 'Assistant[wght].ttf', 'Assistant'),
    'rubik': ('rubik', 'Rubik[wght].ttf', 'Rubik'),
}
# Basic Latin, Latin-1, a few Latin extras, Hebrew and its presentation forms, general punctuation,
# the shekel and euro signs, the trade mark sign and simple arrows.
UNICODES = 'U+0020-007E,U+00A0-00FF,U+0131,U+0152-0153,U+02C6,U+02DA,U+02DC,U+0590-05FF,U+FB1D-FB4F,U+2000-206F,U+20AA,U+20AC,U+2122,U+2190-2193'
RAW = 'https://raw.githubusercontent.com/google/fonts/main/ofl/{dir}/{file}'


def get(url):
    with urllib.request.urlopen(url, timeout=120) as r:
        return r.read()


def blob_sha(data):
    """The git blob id of the bytes, the same id GitHub shows for the file."""
    return hashlib.sha1(b'blob %d\0' % len(data) + data).hexdigest()


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    rows = []
    for name, (folder, file, family) in FONTS.items():
        url = RAW.format(dir=folder, file=urllib.parse.quote(file))
        ttf = get(url)
        lic_url = RAW.format(dir=folder, file='OFL.txt')
        lic = get(lic_url)
        font = TTFont(io.BytesIO(ttf))
        axis = next((a for a in font['fvar'].axes if a.axisTag == 'wght'), None) if 'fvar' in font else None
        opts = subset.Options()
        opts.flavor = 'woff2'
        opts.layout_features = ['*']   # keep kerning, ligatures and Hebrew mark positioning
        opts.name_IDs = ['*']
        opts.name_languages = ['*']
        opts.notdef_outline = True
        opts.hinting = False           # browsers on high-density screens do not need it; it is most of the size
        sub = subset.Subsetter(opts)
        sub.populate(unicodes=subset.parse_unicodes(UNICODES))
        sub.subset(font)
        font.flavor = 'woff2'
        dest = OUT / f'{name}.woff2'
        font.save(dest)
        (OUT / f'{name}-OFL.txt').write_bytes(lic)
        weights = f'{int(axis.minValue)} {int(axis.maxValue)}' if axis else '400'
        rows.append((family, name, url, blob_sha(ttf), len(ttf), lic_url, blob_sha(lic), dest.stat().st_size, weights))
        print(f'{name}.woff2: {dest.stat().st_size / 1024:.1f} KB (from {len(ttf) / 1024:.1f} KB), weights {weights}')
    lines = ['# Self-hosted fonts', '',
             'Built by `tools/fonts.py` (D-044). Every font is under the SIL Open Font License 1.1; its licence is the',
             '`-OFL.txt` file next to it. The fonts were subset to the characters below and converted to WOFF2 with',
             'fontTools; nothing else was changed. The exported site ships only the fonts its style uses.', '',
             f'Characters kept: `{UNICODES}`', '',
             '| Family | File | Weights | Size | Source (google/fonts) | Source blob | Licence blob |', '|---|---|---|---|---|---|---|']
    for family, name, url, sha, size, lic_url, lic_sha, out_size, weights in rows:
        lines.append(f'| {family} | `{name}.woff2` | {weights} | {out_size / 1024:.1f} KB | {url} ({size} bytes) | `{sha}` | `{lic_sha}` |')
    (OUT / 'SOURCES.md').write_text('\n'.join(lines) + '\n', encoding='utf-8')
    return 0


if __name__ == '__main__':
    sys.exit(main())
