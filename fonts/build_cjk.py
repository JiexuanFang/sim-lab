"""Build the self-hosted CJK subset ('SimLab CJK') from Noto Sans CJK SC (SIL OFL 1.1).
Only the characters the UI actually uses are kept, so the two files stay small.
Re-run after changing Chinese strings:  python3 fonts/build_cjk.py
Needs: fonttools + brotli, and the Noto Sans CJK .ttc files (fonts-noto-cjk)."""
import os, re
from fontTools.ttLib import TTCollection
from fontTools import subset

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = ''
for f in ['js/i18n.js', 'index.html', 'js/app.js', 'js/render.js']:
    src += open(os.path.join(ROOT, f), encoding='utf-8').read()
chars = sorted(set(ch for ch in src if ord(ch) > 0x2000))
chars += list('，。、；：？！“”‘’（）《》「」【】…—～·０１２３４５６７８９')
text = ''.join(sorted(set(chars)))
print(len(text), 'glyphs requested')
CSS = []
for style, weights in [('Regular', '100 500'), ('Bold', '600 900')]:
    ttc = TTCollection(f'/usr/share/fonts/opentype/noto/NotoSansCJK-{style}.ttc')
    font = next(f for f in ttc.fonts if f['name'].getDebugName(1) == 'Noto Sans CJK SC')
    opts = subset.Options(); opts.flavor = 'woff2'; opts.hinting = False; opts.desubroutinize = True
    sub = subset.Subsetter(opts); sub.populate(text=text); sub.subset(font)
    out = f'simlab-cjk-{style.lower()}.woff2'
    font.flavor = 'woff2'; font.save(os.path.join(ROOT, 'fonts', out))
    print(out, os.path.getsize(os.path.join(ROOT, 'fonts', out)) // 1024, 'KB')
    CSS.append("@font-face {\n  font-family: 'SimLab CJK';\n  font-style: normal;\n  font-weight: %s;\n  font-display: swap;\n  src: url(./%s) format('woff2');\n  unicode-range: U+2014, U+2026, U+3000-303F, U+4E00-9FFF, U+FF00-FFEF;\n}" % (weights, out))
fc = os.path.join(ROOT, 'fonts', 'fonts.css')
css = open(fc, encoding='utf-8').read()
css = re.sub(r"/\* CJK \*/.*", '', css, flags=re.S).rstrip() + '\n/* CJK */\n' + '\n'.join(CSS) + '\n'
open(fc, 'w', encoding='utf-8').write(css)
