#!/usr/bin/env python3
"""Renders the iOS icon and splash card from the Android launcher drawables. Needs Pillow and Chrome.

Usage: ios/tools/make-icon.py [CHROME]   (default google-chrome). The PNGs are committed; run it when the icon changes.
"""
import pathlib, subprocess, sys, tempfile
import xml.etree.ElementTree as ET
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[2]
DRAWABLES = ROOT / "android/app/src/main/res/drawable"
ASSETS = ROOT / "ios/App/Resources/Assets.xcassets"
CHROME = sys.argv[1] if len(sys.argv) > 1 else "google-chrome"
A = "{http://schemas.android.com/apk/res/android}"


def svg(el):
    get = lambda k, d=None: el.get(A + k, d)
    if el.tag == "group":
        px, py = get("pivotX", "0"), get("pivotY", "0")
        t = f"translate({float(get('translateX', '0')) + float(px)} {float(get('translateY', '0')) + float(py)}) rotate({get('rotation', '0')}) scale({get('scaleX', '1')} {get('scaleY', '1')}) translate(-{px} -{py})"
        return f'<g transform="{t}">' + "".join(map(svg, el)) + "</g>"
    if el.tag != "path":
        sys.exit(f"unsupported <{el.tag}>")
    rgb = lambda c: "none" if c is None else "#" + c.lstrip("#")[-6:]
    return (f'<path d="{get("pathData")}" fill="{rgb(get("fillColor"))}" stroke="{rgb(get("strokeColor"))}" '
            f'stroke-width="{get("strokeWidth", "0")}" stroke-linejoin="{get("strokeLineJoin", "miter")}" '
            f'stroke-linecap="{get("strokeLineCap", "butt")}"/>')


def layer(name):
    return "".join(map(svg, ET.parse(DRAWABLES / name).getroot()))


def render(body, size, out, opaque):
    page = (f'<body style="margin:0;background:transparent"><svg xmlns="http://www.w3.org/2000/svg" width="{size}" '
            f'height="{size}" viewBox="18 18 72 72" style="display:block">{body}</svg></body>')
    with tempfile.TemporaryDirectory() as tmp:
        tmp = pathlib.Path(tmp)
        (tmp / "i.html").write_text(page)
        subprocess.run([CHROME, "--headless", "--no-sandbox", "--hide-scrollbars", "--default-background-color=00000000",
                        f"--user-data-dir={tmp}/p", f"--window-size={size},{size}", f"--screenshot={tmp}/i.png", f"file://{tmp}/i.html"],
                       check=True, capture_output=True, timeout=60)
        image = Image.open(tmp / "i.png")
        assert image.size == (size, size), image.size
        image.convert("RGB" if opaque else "RGBA").save(out)


front = layer("ic_launcher_foreground.xml")
render(layer("ic_launcher_background.xml") + front, 1024, ASSETS / "AppIcon.appiconset/AppIcon.png", True)
badge = ('<clipPath id="b"><circle cx="54" cy="54" r="36"/></clipPath><circle cx="54" cy="54" r="36" fill="#F2B51D"/>'
         f'<g clip-path="url(#b)">{front}</g>')
for scale in (2, 3):
    render(badge, 120 * scale, ASSETS / f"SplashCard.imageset/SplashCard@{scale}x.png", False)
