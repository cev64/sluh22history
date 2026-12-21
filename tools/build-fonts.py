"""Cuts the site's three text faces out of Archivo (SIL Open Font License,
fonts/OFL.txt): one family at three fixed widths, weights left variable.

    npm pack @fontsource-variable/archivo && tar xzf fontsource-variable-archivo-*.tgz
    pip install fonttools brotli
    python3 tools/build-fonts.py package/files/archivo-latin-wdth-normal.woff2"""
import sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

for file, name, width in (("text", "League Text", 100), ("condensed", "League Condensed", 70), ("wide", "League Wide", 120)):
    font = instantiateVariableFont(TTFont(sys.argv[1]), {"wdth": width})
    for record in font["name"].names:
        if record.nameID in (1, 4, 16): record.string = name
        if record.nameID == 6: record.string = name.replace(" ", "")
    font.flavor = "woff2"
    font.save(f"fonts/league-{file}.woff2")
