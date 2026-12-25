#!/usr/bin/env python3
"""Bundle the game into one self-contained HTML file."""
import base64, pathlib

root = pathlib.Path(__file__).parent
fonts = root / 'node_modules/@fontsource'


def face(family, pkg, weight):
    data = (fonts / pkg / 'files' / f'{pkg}-latin-{weight}-normal.woff2').read_bytes()
    b64 = base64.b64encode(data).decode()
    return f"@font-face{{font-family:'{family}';font-weight:{weight};src:url(data:font/woff2;base64,{b64}) format('woff2')}}"


css = ''.join([face('Andika', 'andika', w) for w in (400, 700)]
              + [face('HyperMono', 'atkinson-hyperlegible-mono', w) for w in (400, 700)])
css += (root / 'src/style.css').read_text()
js = '\n'.join((root / 'src' / f'{n}.js').read_text().replace("'use strict';", '').replace('export const', 'const')
               for n in ['art', 'data', 'audio', 'core', 'names', 'friends', 'spells', 'battle', 'raid', 'duel', 'world', 'screens'])

body = f"""<title>Rune Dragons</title>
<meta name="claude:search" content="A 2D retro monster-battle typing game for practising typing. Walk a pixel-art world of magic and dragons, win duels by typing spells before the timer runs out, befriend and evolve creatures, and check progress in a parent report.">
<style>{css}</style>
<div id="stage"><canvas id="game" width="320" height="216" aria-label="Game screen"></canvas><div id="ui"></div></div>
<script>
'use strict';
{js}
boot();
</script>
"""
(root / 'public').mkdir(exist_ok=True)
(root / 'public' / 'index.html').write_text(
    '<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
    '<meta name="viewport" content="width=device-width,initial-scale=1">\n</head>\n<body>\n'
    + body + '</body>\n</html>\n')
print('built', len(body) // 1024, 'KB')
