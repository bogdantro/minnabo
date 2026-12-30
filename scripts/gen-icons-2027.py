"""Turn the final design's icon set (design/final-2027/source/mnx-icons.css) into
src/components/ui/icons2027.ts (data for the Icon component).

    python scripts/gen-icons-2027.py

Run it again when the design's icon file changes. Each `.i-NAME` rule holds one 24 × 24 SVG as a CSS mask;
only path, circle and rect are used, anything else makes the script stop, so a new shape is never dropped
without notice. Names with a dash (`home-f`) are written as they are; the Icon component accepts them.
"""
import json
import os
import re
import sys
from urllib.parse import unquote

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'design', 'final-2027', 'source', 'mnx-icons.css')
OUT = os.path.join(ROOT, 'src', 'components', 'ui', 'icons2027.ts')
SHAPES = ('path', 'circle', 'rect')
# Element attributes the Icon component draws; the rest (stroke colour 'black') is replaced by the icon colour.
KEEP = {'d', 'cx', 'cy', 'r', 'x', 'y', 'width', 'height', 'rx', 'ry', 'fill', 'fill-rule'}


def attr(src, key):
    m = re.search(r'\b' + key + r"=['\"]([^'\"]*)['\"]", src)
    return m.group(1) if m else None


def camel(name):
    """'fill-rule' -> 'fillRule' (react-native-svg prop names)."""
    head, *rest = name.split('-')
    return head + ''.join(p.capitalize() for p in rest)


css = open(SRC, encoding='utf-8').read()
icons = {}
for name, svg in re.findall(r'\.i-([a-z0-9-]+)\{--m:url\("data:image/svg\+xml;utf8,(.*?)"\)', css):
    svg = unquote(svg)
    root = re.search(r'<svg([^>]*)>', svg).group(1)
    body = svg[svg.index('>', svg.index('<svg')) + 1:svg.rindex('</svg>')]
    tags = set(re.findall(r'<([a-z]+)', body))
    if tags - set(SHAPES):
        sys.exit(f'i-{name} uses {sorted(tags - set(SHAPES))} – add support before generating')
    elements = []
    for tag, a in re.findall(r'<(path|circle|rect)\b([^>]*?)/?>', body):
        props = {camel(k): v for k, v in re.findall(r"([a-z-]+)=['\"]([^'\"]*)['\"]", a) if k in KEEP}
        if 'fill' in props:
            # per-element fill: 'none' stays, any colour means «the icon colour»
            props['fill'] = 'none' if props['fill'] == 'none' else 'currentColor'
        elements.append([tag, props])
    width = attr(root, 'stroke-width')
    stroked = attr(root, 'stroke') not in (None, 'none')
    icons[name] = {'f': 1 if attr(root, 'fill') not in (None, 'none') else 0,
                   'w': float(width) if (width and stroked) else None, 'e': elements}

if not icons:
    sys.exit(f'No .i-NAME rules found in {SRC}')

out = [
    '/**',
    ' * Design 2027 (final) icons, generated from design/final-2027/source/mnx-icons.css',
    ' * (24 × 24, stroke 1.7, round caps; chevrons/arrows 2.2, check 2.6).',
    ' * Do not edit by hand: run `python scripts/gen-icons-2027.py` when the design icon file changes.',
    ' */',
    'export type Icon27 = {',
    '  /** 1 = the whole glyph is filled with the icon colour */',
    '  f: 0 | 1;',
    '  /** stroke width from the SVG; null = no stroke (solid glyphs) */',
    '  w: number | null;',
    '  /** shapes; an element `fill` of currentColor/none overrides the glyph fill (e.g. users-f) */',
    "  e: ['path' | 'circle' | 'rect', Record<string, string>][];",
    '};',
    '',
    'export const icons2027 = {',
]
for name, data in sorted(icons.items()):
    out.append(f'  {json.dumps(name)}: {json.dumps(data, ensure_ascii=False, separators=(",", ":"))},')
out += ['} satisfies Record<string, Icon27>;', '', 'export type Icon27Name = keyof typeof icons2027;', '']
open(OUT, 'w', encoding='utf-8', newline='\n').write('\n'.join(out))
print(f'{len(icons)} icons -> {os.path.relpath(OUT, ROOT)}')
