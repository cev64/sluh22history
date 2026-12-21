"""Draws the record book's own icons over the emoji the pages already print.

    pip install fonttools brotli skia-pathops
    python3 tools/build-icon-font.py fonts/league-icons.woff2

A new glyph also needs its code point in the unicode-range in theme.css."""
import math, sys, pathops
from fontTools.fontBuilder import FontBuilder
from fontTools.svgLib.path import parse_path
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
from fontTools.misc.transform import Transform
FG = 0xFFFF
def fill(d):
    p = pathops.Path(); parse_path(d, p.getPen(glyphSet=None)); p.simplify(fix_winding=True); return p
def stroke(d, w):
    p = pathops.Path(); parse_path(d, p.getPen(glyphSet=None))
    p.stroke(w, pathops.LineCap.ROUND_CAP, pathops.LineJoin.ROUND_JOIN, 4); p.convertConicsToQuads(); p.simplify(fix_winding=True); return p
def op(a, b, k): return pathops.op(a, b, k)
U, D = pathops.PathOp.UNION, pathops.PathOp.DIFFERENCE
def union(*ps):
    r = ps[0]
    for p in ps[1:]: r = op(r, p, U)
    return r
def circ(x, y, r): return f"M{x-r} {y}a{r} {r} 0 1 0 {2*r} 0a{r} {r} 0 1 0 {-2*r} 0z"
def star(cx, cy, n, R, r, rot=-90):
    pts = []
    for i in range(2*n):
        a = math.radians(rot + i*180/n); q = R if i % 2 == 0 else r
        pts.append(f"{cx+q*math.cos(a):.3f} {cy+q*math.sin(a):.3f}")
    return "M" + "L".join(pts) + "z"

cup = union(
    fill("M6.8 3.2h10.4v5.6a5.2 5.2 0 0 1-10.4 0z"),
    stroke("M6.8 5H3.9v1.2a3.7 3.7 0 0 0 3.5 3.7", 1.6), stroke("M17.2 5h2.9v1.2a3.7 3.7 0 0 1-3.5 3.7", 1.6),
    fill("M10.9 13h2.2v4.6h-2.2z"), stroke("M8.6 19h6.8", 2.6))
pile = op(op(fill("M12.1 2.9c2.3.2 3.7 1.7 3.3 3.6 1.9.3 2.9 2.1 2.1 3.9 2 .5 2.9 2.6 1.9 4.4 1.8.6 2.6 2.4 1.9 4.1-.5 1.2-1.6 2-3 2H5.7c-1.4 0-2.5-.8-3-2-.7-1.7.1-3.5 1.9-4.1-1-1.8-.1-3.9 1.9-4.4-.6-1.9.7-3.6 2.7-3.7 1.9-.2 3-1.6 2.9-3.8z"),
    fill(circ(9.2, 14.2, 1.25) + circ(14.8, 14.2, 1.25)), D), stroke("M9.3 17.4c1.6 1.2 3.8 1.2 5.4 0", 1.3), D)
flame = op(fill("M12.6 2.3c.7 3.6 6 5.7 6 11.6a6.6 6.6 0 0 1-13.2 0c0-2.6 1.2-4.4 2.6-5.7.2 1.6.9 2.6 2 3-.4-3.1.3-6.7 2.6-8.9z"),
    fill("M12.3 13.2c.4 1.6 2.2 2.1 2.2 4.1a2.5 2.5 0 0 1-5 0c0-1.8 1.9-2.4 2.8-4.1z"), D)
burst = fill(star(12, 12, 9, 10.2, 5.6))
chart = union(stroke("M3.8 3.8v16.4h16.4", 1.9), stroke("M7.8 15.2l4-4.6 3 2.8 5-6", 1.9), stroke("M15.9 7.2h4.1v4.1", 1.9))
s5 = star(12, 12.6, 5, 9, 4.0); st = union(fill(s5), stroke(s5, 1.4))
ribbon = fill("M5.6 2.4h4.6l2.6 6.4-3.6 1.6zM18.4 2.4h-4.6l-2.6 6.4 3.6 1.6z")
disc = fill(circ(12, 15.2, 6.4)); ring = op(disc, fill(circ(12, 15.2, 4.5)), D)

def poly(pts): return "M" + "L".join(f"{x} {y}" for x, y in pts) + "z"
def spin(d, a, x=12, y=12):
    p = pathops.Path(); parse_path(d, TransformPen(p.getPen(glyphSet=None), Transform().translate(x, y).rotate(math.radians(a)).translate(-x, -y))); return p
W = 1.9
medal = union(op(fill("M5.6 2.4h4.6l2.6 6.4-3.6 1.6zM18.4 2.4h-4.6l-2.6 6.4 3.6 1.6z"), fill(circ(12, 15.2, 7.8)), D),
    op(fill(circ(12, 15.2, 6.4)), fill(star(12, 15.4, 5, 3.6, 1.6)), D))
again = union(stroke("M4 11V9.6A3.4 3.4 0 0 1 7.4 6.2H19.4", W), stroke("M16.4 3l3.4 3.2-3.4 3.2", W),
    stroke("M20 13v1.4a3.4 3.4 0 0 1-3.4 3.4H4.6", W), stroke("M7.6 14.6l-3.4 3.2 3.4 3.2", W))
shake = union(stroke("M2.8 7.2l3.4-1.4 5 1.2 1.6-1 5.2-.4 3.2 1.6", W), stroke("M2.8 14.6l2.6.2 4.8 4.2c.9.7 2 .6 2.7-.1l6-5.6 2.3-.3", W),
    stroke("M12.6 6.2L8.8 9.8c.9 1.6 2.8 1.6 4.2.4l1.2-.9 4.6 4.2", W))
target = union(stroke(circ(12, 12, 8.8), W), stroke(circ(12, 12, 4.7), W), fill(circ(12, 12, 1.7)))
sword = lambda s: union(stroke(f"M{12-s*8.2} 3.8L{12+s*4.6} 16.6", 2.3), stroke(f"M{12+s*1.4} 18.2L{12+s*6.2} 13.4", W), stroke(f"M{12+s*5} 17l{s*3.4} 3.4", W))
swords = union(op(sword(1), stroke("M20.2 3.8L7.4 16.6", 4.4), D), sword(-1))
scales = union(stroke("M12 3.4v16.8", W), stroke("M7.6 20.4h8.8", W), stroke("M4.6 6.6h14.8", W),
    stroke("M5.4 6.8L2.7 13.4h5.4z", 1.5), stroke("M18.6 6.8l-2.7 6.6h5.4z", 1.5), fill("M2 13h6.8a3.4 3.4 0 0 1-6.8 0z"), fill("M15.2 13h6.8a3.4 3.4 0 0 1-6.8 0z"))
broom = union(stroke("M20 4l-7.4 7.4", W), stroke("M9.4 9.8l4.8 4.8", W),
    op(fill("M8.2 10.8l5 5c-.6 3-2.7 4.9-5.8 5.4C5.8 21.4 4 21 2.8 20.6c2-1.4 2.6-3.2 2.9-5.4.2-2 .9-3.4 2.5-4.4z"), union(stroke("M5.6 20.6c1.4-1 2.2-2.2 2.6-3.7", 1.2), stroke("M9.2 20.2c1-.8 1.7-1.8 2-2.9", 1.2)), D))
ice = union(stroke("M12 2.9l7.9 4.5v9.2L12 21.1l-7.9-4.5V7.4z", W), stroke("M4.5 7.7L12 12l7.5-4.3M12 12v8.6", W))
cal = union(stroke("M5.4 5.2h13.2a1.6 1.6 0 0 1 1.6 1.6v11.8a1.6 1.6 0 0 1-1.6 1.6H5.4a1.6 1.6 0 0 1-1.6-1.6V6.8a1.6 1.6 0 0 1 1.6-1.6z", W),
    fill("M3.8 6h16.4v4.4H3.8z"), stroke("M8 3v3.4M16 3v3.4", W), fill("M7.2 13.4h2.6V16H7.2zM14.2 13.4h2.6V16h-2.6z"))
hundred = union(stroke("M2.8 7.6l2.6-1.9v9.6", W), stroke("M11.1 5.8c1.8 0 2.7 2 2.7 4.7s-.9 4.7-2.7 4.7-2.7-2-2.7-4.7.9-4.7 2.7-4.7z", W),
    stroke("M18.9 5.8c1.8 0 2.7 2 2.7 4.7s-.9 4.7-2.7 4.7-2.7-2-2.7-4.7.9-4.7 2.7-4.7z", W), stroke("M5 19.6h14", W))

PAL = ["#CBD0DB", "#98A2B5", "#D9A878", "#A96F3C", "#EFCB78", "#C99B3F", "#76829B"]
# codepoint: name, [(path, palette index)]
G = {0x1F3C6: ("cup", [(cup, FG)]), 0x1F4A9: ("pile", [(pile, FG)]), 0x1F525: ("flame", [(flame, FG)]),
     0x1F4A5: ("burst", [(burst, FG)]), 0x1F4C8: ("chart", [(chart, FG)]), 0x2B50: ("star", [(st, FG)]),
     0x1F3C5: ("medal", [(medal, FG)]), 0x1F501: ("again", [(again, FG)]), 0x1F91D: ("shake", [(shake, FG)]),
     0x1F3AF: ("target", [(target, FG)]), 0x2694: ("swords", [(swords, FG)]), 0x2696: ("scales", [(scales, FG)]),
     0x1F9F9: ("broom", [(broom, FG)]), 0x1F9CA: ("ice", [(ice, FG)]), 0x1F4C5: ("calendar", [(cal, FG)]), 0x1F4AF: ("hundred", [(hundred, FG)]),
     0x1F947: ("first", [(ribbon, 6), (disc, 4), (ring, 5)]),
     0x1F948: ("second", [(ribbon, 6), (disc, 0), (ring, 1)]),
     0x1F949: ("third", [(ribbon, 6), (disc, 2), (ring, 3)])}
UPM, S = 960, 40; ASC = 820
def glyph(path):
    pen = TTGlyphPen(None); path.draw(TransformPen(Cu2QuPen(pen, .5, reverse_direction=True), (S, 0, 0, -S, 0, ASC))); return pen.glyph()
glyphs = {".notdef": TTGlyphPen(None).glyph()}; cmap = {}; colr = {}
for cp, (name, layers) in G.items():
    whole = layers[0][0] if len(layers) == 1 else union(*[l[0] for l in layers])
    glyphs[name] = glyph(whole); cmap[cp] = name; colr[name] = []
    for i, (p, c) in enumerate(layers):
        glyphs[f"{name}.{i}"] = glyph(p); colr[name].append((f"{name}.{i}", c))
# the emoji presentation selector after a sword or a pair of scales: nothing to draw
glyphs["vs16"] = TTGlyphPen(None).glyph(); cmap[0xFE0F] = "vs16"
order = list(glyphs)
fb = FontBuilder(UPM, isTTF=True); fb.setupGlyphOrder(order); fb.setupCharacterMap(cmap); fb.setupGlyf(glyphs)
fb.setupHorizontalMetrics({n: (0 if n == "vs16" else UPM, 0) for n in order}); fb.setupHorizontalHeader(ascent=ASC, descent=ASC-UPM)
fb.setupNameTable({"familyName": "League Icons", "styleName": "Regular"}); fb.setupOS2(sTypoAscender=ASC, sTypoDescender=ASC-UPM, usWinAscent=ASC, usWinDescent=UPM-ASC); fb.setupPost()
fb.setupCOLR(colr); fb.setupCPAL([[tuple(int(h[i:i+2], 16)/255 for i in (1, 3, 5)) + (1,) for h in PAL]])
fb.font.flavor = "woff2"; fb.save(sys.argv[1])
