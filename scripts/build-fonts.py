"""Build the static font instances in assets/fonts from the google/fonts variable sources.

resvg renders only the default instance of a variable font, so we pin each axis here.
Usage: python3 scripts/build-fonts.py <dir with google/fonts ofl/{family}/ sources>
Requires fontTools (pip install fonttools). Output: assets/fonts/*.ttf + per-family OFL.txt.
"""
import os
import shutil
import sys

from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(__file__), "..", "assets", "fonts")

# (source, output file, family name, axis pins, italic). Family names are unique per instance
# so the renderer can address each one by family alone.
INSTANCES = [
    ("caveat/Caveat[wght].ttf", "Caveat-Medium.ttf", "Caveat Medium", {"wght": 500}, False),
    ("fraunces/Fraunces[SOFT,WONK,opsz,wght].ttf", "FrauncesText-Regular.ttf", "Fraunces Text",
     {"opsz": 12, "wght": 400, "SOFT": 50, "WONK": 0}, False),
    ("fraunces/Fraunces[SOFT,WONK,opsz,wght].ttf", "FrauncesDisplay-Light.ttf", "Fraunces Display Light",
     {"opsz": 144, "wght": 300, "SOFT": 100, "WONK": 0}, False),
    ("fraunces/Fraunces[SOFT,WONK,opsz,wght].ttf", "FrauncesDisplay-SemiBold.ttf", "Fraunces Display SemiBold",
     {"opsz": 144, "wght": 600, "SOFT": 50, "WONK": 0}, False),
    ("fraunces/Fraunces-Italic[SOFT,WONK,opsz,wght].ttf", "FrauncesDisplay-Italic.ttf", "Fraunces Display Italic",
     {"opsz": 144, "wght": 380, "SOFT": 100, "WONK": 1}, True),
    ("inter/Inter[opsz,wght].ttf", "Inter-Regular.ttf", "Inter Regular", {"opsz": 14, "wght": 400}, False),
    ("inter/Inter[opsz,wght].ttf", "Inter-SemiBold.ttf", "Inter SemiBold", {"opsz": 14, "wght": 600}, False),
    ("bricolagegrotesque/BricolageGrotesque[opsz,wdth,wght].ttf", "BricolageGrotesque-ExtraBold.ttf",
     "Bricolage ExtraBold", {"opsz": 96, "wdth": 100, "wght": 800}, False),
    ("bricolagegrotesque/BricolageGrotesque[opsz,wdth,wght].ttf", "BricolageGrotesque-CondensedBold.ttf",
     "Bricolage Condensed", {"opsz": 96, "wdth": 75, "wght": 700}, False),
    # Cyrillic and Greek fallback for the serif message font (Fraunces has neither).
    ("literata/Literata[opsz,wght].ttf", "Literata-Regular.ttf", "Literata", {"opsz": 12, "wght": 400}, False),
]


def set_names(font: TTFont, family: str, italic: bool) -> None:
    name = font["name"]
    style = "Italic" if italic else "Regular"
    for rec in list(name.names):
        if rec.nameID in (16, 17, 21, 22, 25):
            name.removeNames(nameID=rec.nameID)
    ps = family.replace(" ", "") + "-" + style
    for nid, val in ((1, family), (2, style), (4, f"{family} {style}" if italic else family), (6, ps), (3, ps)):
        name.setName(val, nid, 3, 1, 0x409)
        name.setName(val, nid, 1, 0, 0)
    os2 = font["OS/2"]
    os2.usWeightClass = 400
    os2.fsSelection = (os2.fsSelection & ~0b1100001) | (0b1 if italic else 0b1000000)
    font["head"].macStyle = 0b10 if italic else 0


os.makedirs(OUT, exist_ok=True)
for src, out, family, pins, italic in INSTANCES:
    font = TTFont(os.path.join(SRC, src))
    static = instantiateVariableFont(font, pins)
    set_names(static, family, italic)
    static.save(os.path.join(OUT, out))
    print("wrote", out)

# Dancing Script has a Reserved Font Name, so we ship it unmodified (its default instance is wght 400).
shutil.copy(os.path.join(SRC, "dancingscript/DancingScript[wght].ttf"), os.path.join(OUT, "DancingScript[wght].ttf"))
# Static fallbacks for scripts the message fonts lack, shipped unmodified (Marck Script has a Reserved Font Name):
# Marck Script for Cyrillic in the script font, Mansalva for Greek in the handwritten and script fonts.
for src in ("marckscript/MarckScript-Regular.ttf", "mansalva/Mansalva-Regular.ttf"):
    shutil.copy(os.path.join(SRC, src), os.path.join(OUT, os.path.basename(src)))
for fam in ("caveat", "dancingscript", "fraunces", "inter", "bricolagegrotesque", "literata", "marckscript", "mansalva"):
    shutil.copy(os.path.join(SRC, fam, "OFL.txt"), os.path.join(OUT, f"OFL-{fam}.txt"))
