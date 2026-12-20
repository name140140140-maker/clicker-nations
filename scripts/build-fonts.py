#!/usr/bin/env python3
"""Збирає шрифти гри в public/fonts (потрібен лише python3 + fonttools, у збірці Vite не бере участі):
   1) pixel-lands.woff — власний піксельний шрифт 5×7 (заголовки; великі літери латиниці й кирилиці uk/ru, цифри, розділові знаки);
   2) fira-sans-*.woff — підмножина Fira Sans (SIL OFL 1.1) для тексту.
   Запуск: python3 scripts/build-fonts.py [шлях/до/FiraSans]"""
import os, sys
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
from fontTools import subset

OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'fonts')
PX = 100          # одиниць на «піксель»; em = 10 пікселів => font-size 20px дає піксель 2px
H = 7             # висота великої літери в пікселях

# ---- гліфи: 7 рядків (+ 'a' — рядок над літерою, 'b' — рядок під базовою лінією) ----
G = {}
def g(ch, rows, a=None, b=None): G[ch] = (rows.split(), a, b)

g('A', ".###. #...# #...# ##### #...# #...# #...#")
g('B', "####. #...# #...# ####. #...# #...# ####.")
g('C', ".#### #.... #.... #.... #.... #.... .####")
g('D', "####. #...# #...# #...# #...# #...# ####.")
g('E', "##### #.... #.... ####. #.... #.... #####")
g('F', "##### #.... #.... ####. #.... #.... #....")
g('G', ".#### #.... #.... #.### #...# #...# .###.")
g('H', "#...# #...# #...# ##### #...# #...# #...#")
g('I', "##### ..#.. ..#.. ..#.. ..#.. ..#.. #####")
g('J', "..### ...#. ...#. ...#. ...#. #..#. .##..")
g('K', "#...# #..#. #.#.. ##... #.#.. #..#. #...#")
g('L', "#.... #.... #.... #.... #.... #.... #####")
g('M', "#...# ##.## #.#.# #.#.# #...# #...# #...#")
g('N', "#...# ##..# #.#.# #..## #...# #...# #...#")
g('O', ".###. #...# #...# #...# #...# #...# .###.")
g('P', "####. #...# #...# ####. #.... #.... #....")
g('Q', ".###. #...# #...# #...# #.#.# #..#. .##.#")
g('R', "####. #...# #...# ####. #.#.. #..#. #...#")
g('S', ".#### #.... #.... .###. ....# ....# ####.")
g('T', "##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..")
g('U', "#...# #...# #...# #...# #...# #...# .###.")
g('V', "#...# #...# #...# #...# #...# .#.#. ..#..")
g('W', "#...# #...# #...# #.#.# #.#.# ##.## #...#")
g('X', "#...# #...# .#.#. ..#.. .#.#. #...# #...#")
g('Y', "#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..")
g('Z', "##### ....# ...#. ..#.. .#... #.... #####")
# кирилиця (літери, що збігаються з латиницею, беруть ті самі гліфи)
g('Б', "##### #.... #.... ####. #...# #...# ####.")
g('Г', "##### #.... #.... #.... #.... #.... #....")
g('Ґ', "##### #.... #.... #.... #.... #.... #....", a="....#")
g('Д', "..##. .#.#. #..#. #..#. #..#. ##### #...#")
g('Ё', "##### #.... #.... ####. #.... #.... #####", a=".#.#.")
g('Ж', "#.#.# #.#.# .###. ..#.. .###. #.#.# #.#.#")
g('З', "####. ....# ....# .###. ....# ....# ####.")
g('И', "#...# #...# #..## #.#.# ##..# #...# #...#")
g('Й', "#...# #...# #..## #.#.# ##..# #...# #...#", a=".###.")
g('Л', "..### .#..# .#..# .#..# .#..# #...# #...#")
g('П', "##### #...# #...# #...# #...# #...# #...#")
g('У', "#...# #...# #...# .#### ....# ...#. .##..")
g('Ф', "..#.. .###. #.#.# #.#.# #.#.# .###. ..#..")
g('Ц', "#..#. #..#. #..#. #..#. #..#. #..#. #####", b="....#")
g('Ч', "#...# #...# #...# .#### ....# ....# ....#")
g('Ш', "#.#.# #.#.# #.#.# #.#.# #.#.# #.#.# #####")
g('Щ', "#.#.# #.#.# #.#.# #.#.# #.#.# #.#.# #####", b="....#")
g('Ъ', "##... .#... .#... .###. .#..# .#..# .###.")
g('Ы', "#.....# #.....# #.....# ####..# #...#.# #...#.# ####..#")
g('Ь', "#.... #.... #.... ####. #...# #...# ####.")
g('Э', "####. ....# ....# ..### ....# ....# ####.")
g('Ю', "#..##. #.#..# #.#..# ###..# #.#..# #.#..# #..##.")
g('Я', ".#### #...# #...# .#### ..#.# .#..# #...#")
g('І', "##### ..#.. ..#.. ..#.. ..#.. ..#.. #####")
g('Ї', "##### ..#.. ..#.. ..#.. ..#.. ..#.. #####", a=".#.#.")
g('Є', ".#### #.... #.... ###.. #.... #.... .####")
# цифри
g('0', ".###. #...# #..## #.#.# ##..# #...# .###.")
g('1', "..#.. .##.. ..#.. ..#.. ..#.. ..#.. .###.")
g('2', ".###. #...# ....# ...#. ..#.. .#... #####")
g('3', "####. ....# ....# .###. ....# ....# ####.")
g('4', "...#. ..##. .#.#. #..#. ##### ...#. ...#.")
g('5', "##### #.... ####. ....# ....# #...# .###.")
g('6', "..##. .#... #.... ####. #...# #...# .###.")
g('7', "##### ....# ...#. ..#.. .#... .#... .#...")
g('8', ".###. #...# #...# .###. #...# #...# .###.")
g('9', ".###. #...# #...# .#### ....# ...#. .##..")
# розділові знаки (рядки 0..6; порожні рядки — '.')
g('.', ". . . . . . #")
g(',', ". . . . . # #")
g(':', ". . # . . # .")
g(';', ". . # . . # #")
g('!', "# # # # # . #")
g('?', ".###. #...# ....# ...#. ..#.. ..... ..#..")
g("'", "# # . . . . .")
g('"', "#.# #.# . . . . .")
g('-', ". . . #### . . .")
g('+', ". ..#.. ..#.. ##### ..#.. ..#.. .")
g('=', ". . ##### . ##### . .")
g('/', "....# ....# ...#. ..#.. .#... #.... #....")
g('%', "##..# ##..# ...#. ..#.. .#... #..## #..##")
g('(', "..# .#. #.. #.. #.. .#. ..#")
g(')', "#.. .#. ..# ..# ..# .#. #..")
g('[', "### #.. #.. #.. #.. #.. ###")
g(']', "### ..# ..# ..# ..# ..# ###")
g('<', ". ...# ..#. .#.. ..#. ...# .")
g('>', ". #... .#.. ..#. .#.. #... .")
g('*', ". .#.#. ..#.. ##### ..#.. .#.#. .")
g('#', ". .#.#. ##### .#.#. ##### .#.#. .")
g('&', ".##.. #..#. #.#.. .#... #.#.# #..#. .##.#")
g('_', ". . . . . . .", b="#####")
g('@', ".###. #...# #.### #.#.# #.### #.... .####")
g('×', ". #...# .#.#. ..#.. .#.#. #...# .")
g('·', ". . . # . . .")
g('…', ". . . . . . #.#.#")
g('—', ". . . ##### . . .")
g('°', ".#. #.# .#. . . . .")
g(' ', ". . . . . . .")


# ---- збирання піксельного шрифту ----
LOOKALIKE = {'А': 'A', 'В': 'B', 'С': 'C', 'Е': 'E', 'Н': 'H', 'К': 'K', 'М': 'M', 'О': 'O', 'Р': 'P', 'Т': 'T', 'Х': 'X'}
ADV_SPACE = 3

def build_pixel():
    glyph_order = ['.notdef']; glyphs = {}; metrics = {}; cmap = {}
    def pen_rect(pen, x0, y0, x1, y1):
        pen.moveTo((x0, y0)); pen.lineTo((x0, y1)); pen.lineTo((x1, y1)); pen.lineTo((x1, y0)); pen.closePath()
    def draw(rows, a, b, width):
        pen = TTGlyphPen(None)
        allrows = ([a] if a else []) + rows + ([b] if b else [])
        # y: базова лінія = 0; рядок r (0 зверху) => y_top = (H - r)*PX; рядок над літерою — вище, під — нижче
        offset_top = 1 if a else 0
        for k, row in enumerate(allrows):
            r = k - offset_top
            y1 = (H - r) * PX; y0 = y1 - PX
            c = 0
            while c < len(row):
                if row[c] == '#':
                    d = c
                    while d < len(row) and row[d] == '#': d += 1
                    pen_rect(pen, c * PX, y0, d * PX + 1, y1 + 1)   # +1: перекриття проти швів при дробовому масштабі
                    c = d
                else: c += 1
        return pen.glyph()
    notdef = TTGlyphPen(None); pen_rect(notdef, 0, 0, 5 * PX, 7 * PX); pen_rect(notdef, PX, PX, 4 * PX, 6 * PX)
    glyphs['.notdef'] = notdef.glyph(); metrics['.notdef'] = (6 * PX, 0)
    for ch, (rows, a, b) in G.items():
        width = max(max(len(r) for r in rows), len(a or ''), len(b or ''))
        rows = [r.ljust(width, '.') for r in rows]; a = a.ljust(width, '.') if a else None; b = b.ljust(width, '.') if b else None
        name = 'uni%04X' % ord(ch); glyph_order.append(name)
        glyphs[name] = draw(rows, a, b, width)
        metrics[name] = ((ADV_SPACE if ch == ' ' else width + 1) * PX, 0)
        cmap[ord(ch)] = name
    # малі літери = великі гліфи
    for ch in list(G.keys()):
        lo = ch.lower()
        if lo != ch and len(lo) == 1: cmap[ord(lo)] = cmap[ord(ch)]
    for cyr, lat in LOOKALIKE.items():
        cmap[ord(cyr)] = cmap[ord(lat)]; cmap[ord(cyr.lower())] = cmap[ord(lat)]
    cmap[0x2019] = cmap[ord("'")]; cmap[0x2018] = cmap[ord("'")]; cmap[0x2013] = cmap[ord('-')]; cmap[0xA0] = cmap[ord(' ')]; cmap[0x2212] = cmap[ord('-')]
    fb = FontBuilder(10 * PX, isTTF=True)
    fb.setupGlyphOrder(glyph_order); fb.setupCharacterMap(cmap); fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics({n: (adv, 0) for n, (adv, _) in metrics.items()})
    fb.setupHorizontalHeader(ascent=900, descent=-200)
    fb.setupNameTable({'familyName': 'Pixel Lands', 'styleName': 'Regular', 'uniqueFontIdentifier': 'PixelLands-Regular',
                       'fullName': 'Pixel Lands', 'psName': 'PixelLands-Regular', 'version': 'Version 1.0',
                       'copyright': 'Pixel Lands pixel font. Public domain (CC0).'})
    fb.setupOS2(sTypoAscender=900, sTypoDescender=-200, usWinAscent=900, usWinDescent=200, sxHeight=700, sCapHeight=700)
    fb.setupPost(isFixedPitch=0)
    path = os.path.join(OUT, 'pixel-lands.ttf'); fb.save(path)
    f = TTFont(path); f.flavor = 'woff'; f.save(os.path.join(OUT, 'pixel-lands.woff')); os.remove(path)
    return len(G)

def build_fira(src_dir):
    ranges = list(range(0x20, 0x7F)) + list(range(0xA0, 0x100)) + list(range(0x400, 0x4FF)) + \
             list(range(0x2010, 0x2028)) + list(range(0x2030, 0x203B)) + [0x2116, 0x2122, 0x2190, 0x2191, 0x2192, 0x2193, 0x2212, 0x00D7, 0x2022, 0x2026]
    for weight in ('Regular', 'Medium', 'Bold'):
        src = os.path.join(src_dir, f'FiraSans-{weight}.ttf')
        opts = subset.Options(); opts.flavor = 'woff'; opts.layout_features = ['kern', 'liga', 'calt', 'ccmp', 'locl']; opts.notdef_outline = True
        font = subset.load_font(src, opts); sub = subset.Subsetter(opts); sub.populate(unicodes=ranges); sub.subset(font)
        subset.save_font(font, os.path.join(OUT, f'fira-sans-{weight.lower()}.woff'), opts)

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    print('піксельних гліфів:', build_pixel())
    fira = sys.argv[1] if len(sys.argv) > 1 else '/usr/share/fonts/truetype/google-fonts/ofl/firasans'
    if os.path.isdir(fira): build_fira(fira); print('Fira Sans підмножина готова')
    else: print('Fira Sans не знайдено — пропущено (використай уже готові файли в public/fonts)')
