#!/usr/bin/env python3
"""Склеивает src/* в один dist/index.html. Шрифт Fira Sans (OFL) урезается до нужных знаков и встраивается."""
import base64, io, os, sys
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.abspath(__file__))
FONT_DIR = "/usr/share/fonts/truetype/google-fonts/ofl/firasans"
WEIGHTS = [("FiraSans-Regular.ttf", 400), ("FiraSans-SemiBold.ttf", 600)]
UNICODES = (list(range(0x20, 0x7F)) + [0xA0, 0xAB, 0xBB, 0xB0, 0xB1, 0xB2, 0xB3, 0xB7, 0xD7, 0xD8, 0xF8]
            + list(range(0x410, 0x450)) + [0x401, 0x451]
            + [0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x201E, 0x2026, 0x2030, 0x20BD, 0x2116, 0x2192,
               0x2212, 0x221A, 0x2248, 0x2264, 0x2265, 0x394, 0x3C1, 0x3C6])

def read(name):
    with open(os.path.join(ROOT, "src", name), encoding="utf-8") as f:
        return f.read()

def font_face(file, weight):
    opts = subset.Options()
    opts.layout_features = ["kern", "tnum", "lnum", "case", "locl", "ccmp", "mark", "mkmk"]
    opts.flavor = "woff"
    opts.with_zopfli = False
    opts.desubroutinize = True
    opts.name_IDs = [1, 2]
    opts.notdef_outline = True
    font = TTFont(os.path.join(FONT_DIR, file))
    sub = subset.Subsetter(opts)
    sub.populate(unicodes=UNICODES)
    sub.subset(font)
    buf = io.BytesIO()
    font.flavor = "woff"
    font.save(buf)
    b64 = base64.b64encode(buf.getvalue()).decode()
    return ("@font-face{font-family:'Fira Sans';font-style:normal;font-weight:%d;font-display:swap;"
            "src:url(data:font/woff;base64,%s) format('woff')}" % (weight, b64)), len(buf.getvalue())

def main():
    faces, total = [], 0
    for file, weight in WEIGHTS:
        css, n = font_face(file, weight)
        faces.append(css); total += n
    html = read("index.template.html")
    for mark, text in (("/*FONTS*/", "\n".join(faces)), ("/*CSS*/", read("styles.css")),
                       ("/*DATA*/", read("data.js")), ("/*CALC*/", read("calc.js")), ("/*APP*/", read("app.js"))):
        assert mark in html, mark
        assert "</script" not in text.lower(), mark
        html = html.replace(mark, text)
    os.makedirs(os.path.join(ROOT, "dist"), exist_ok=True)
    out = os.path.join(ROOT, "dist", "index.html")
    with open(out, "w", encoding="utf-8") as f:
        f.write(html)
    print("dist/index.html: %.0f КБ (шрифты %.0f КБ)" % (len(html.encode()) / 1024, total / 1024))

if __name__ == "__main__":
    main()
