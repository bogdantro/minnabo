"""Turn design/2027/icons/*.svg into src/components/ui/icons2027.ts (data for the Icon component).

    python scripts/gen-icons-2027.py

Run it again when an SVG is added or changed. Only path, circle and rect are used by the set;
anything else makes the script stop, so a new shape is never dropped without notice.
"""
import glob
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'design', '2027', 'icons')
OUT = os.path.join(ROOT, 'src', 'components', 'ui', 'icons2027.ts')
SHAPES = ('path', 'circle', 'rect')


def attr(src, key):
    m = re.search(key + r"=['\"]([^'\"]*)['\"]", src)
    return m.group(1) if m else None


def camel(name):
    """'stroke-width' -> 'strokeWidth' (react-native-svg prop names)."""
    head, *rest = name.split('-')
    return head + ''.join(p.capitalize() for p in rest)


icons = {}
for f in sorted(glob.glob(os.path.join(SRC, '*.svg'))):
    name = os.path.basename(f)[:-4]
    svg = open(f, encoding='utf-8').read()
    svg = re.sub(r'<metadata>.*?</metadata>', '', svg, flags=re.S)  # c2pa manifest, not drawing
    root = re.search(r'<svg([^>]*)>', svg).group(1)
    body = svg[svg.index('>', svg.index('<svg')) + 1:svg.rindex('</svg>')]
    tags = set(re.findall(r'<([a-z]+)', body))
    if tags - set(SHAPES):
        sys.exit(f'{name}.svg uses {sorted(tags - set(SHAPES))} – add support before generating')
    elements = [[tag, {camel(k): v for k, v in re.findall(r"([a-z-]+)=['\"]([^'\"]*)['\"]", a)}]
                for tag, a in re.findall(r'<(path|circle|rect)\b([^>]*?)/?>', body)]
    width = attr(root, 'stroke-width')
    icons[name] = {'f': 1 if attr(root, 'fill') == 'currentColor' else 0,
                   'w': float(width) if width else None, 'e': elements}

out = [
    '/**',
    ' * Design 2027 icons, generated from design/2027/icons/*.svg (24 × 24, stroke 1.7, round caps; check 2.6).',
    ' * Do not edit by hand: run `python scripts/gen-icons-2027.py` when the SVGs change.',
    ' */',
    "export type Icon27 = {",
    '  /** 1 = solid glyph (fill currentColor, no stroke) */',
    '  f: 0 | 1;',
    '  /** stroke width from the SVG (null for solid glyphs) */',
    '  w: number | null;',
    "  e: ['path' | 'circle' | 'rect', Record<string, string>][];",
    '};',
    '',
    'export const icons2027 = {',
]
for name, data in icons.items():
    out.append(f'  {json.dumps(name)}: {json.dumps(data, ensure_ascii=False, separators=(",", ":"))},')
out += ['} satisfies Record<string, Icon27>;', '', 'export type Icon27Name = keyof typeof icons2027;', '']
open(OUT, 'w', encoding='utf-8', newline='\n').write('\n'.join(out))
print(f'{len(icons)} icons -> {os.path.relpath(OUT, ROOT)}')
