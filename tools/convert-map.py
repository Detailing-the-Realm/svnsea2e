"""Convert the official Map of Théah PDF into a WebP image for Foundry.

The map is not redistributed with the system (Chaosium's Fan Material Policy does not cover VTTs):
each GM downloads it from Chaosium and converts it locally.

    pip install pymupdf pillow
    python tools/convert-map.py --download -o theah.webp
    python tools/convert-map.py "7th Sea - Map of Théah.pdf" -o theah.webp
    python tools/convert-map.py --self-test

The PDF holds one embedded raster (2453x1589 px): it is extracted at its native size, never upscaled.
Upload the result to your Foundry Data folder (e.g. svnsea2e-maps/theah.webp) and pick it in Import Map.
"""
import argparse
import io
import sys
import tempfile
import urllib.request
from pathlib import Path

import pymupdf
from PIL import Image

MAP_URL = "https://www.chaosium.com/content/FreePDFs/7th%20Sea/7th%20Sea%20-%20Map%20of%20Th%C3%A9ah.pdf"


def largest_image(pdf_path):
    """The biggest raster on the first page, or the page rendered at 200 dpi if it has none."""
    with pymupdf.open(pdf_path) as doc:
        page = doc[0]
        xrefs = [img[0] for img in page.get_images(full=True)]
        if not xrefs:
            pix = page.get_pixmap(dpi=200)
        else:
            pix = max((pymupdf.Pixmap(doc, x) for x in xrefs), key=lambda p: p.width * p.height)
            if pix.alpha or pix.n > 3:
                pix = pymupdf.Pixmap(pymupdf.csRGB, pix)
        return Image.frombytes("RGB", (pix.width, pix.height), pix.samples)


def convert(pdf_path, out_path, quality=85):
    img = largest_image(pdf_path)
    img.save(out_path, "WEBP", quality=quality, method=6)
    return img.size


def download(dest_dir):
    dest = Path(dest_dir) / "map-of-theah.pdf"
    req = urllib.request.Request(MAP_URL, headers={"User-Agent": "svnsea2e-convert-map"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        if "pdf" not in resp.headers.get("Content-Type", ""):
            raise SystemExit(f"unexpected content type: {resp.headers.get('Content-Type')}")
        dest.write_bytes(resp.read())
    return dest


def self_test():
    """Builds a one-page PDF around a 300x200 image and checks the WebP keeps that size."""
    with tempfile.TemporaryDirectory() as tmp:
        png = io.BytesIO()
        Image.new("RGB", (300, 200), (27, 54, 93)).save(png, "PNG")
        pdf = Path(tmp) / "fixture.pdf"
        with pymupdf.open() as doc:
            page = doc.new_page(width=600, height=400)
            page.insert_image(page.rect, stream=png.getvalue())
            doc.save(pdf)
        out = Path(tmp) / "out.webp"
        size = convert(pdf, out)
        assert size == (300, 200), size
        with Image.open(out) as img:
            assert img.format == "WEBP" and img.size == (300, 200), (img.format, img.size)
    print("self-test ok")


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("pdf", nargs="?", help="local Map of Théah PDF")
    ap.add_argument("-o", "--out", default="theah.webp")
    ap.add_argument("-q", "--quality", type=int, default=85)
    ap.add_argument("--download", action="store_true", help="download the PDF from Chaosium first")
    ap.add_argument("--self-test", action="store_true")
    args = ap.parse_args(argv)
    if args.self_test:
        return self_test()
    if not args.pdf and not args.download:
        ap.error("give a PDF path or --download")
    with tempfile.TemporaryDirectory() as tmp:
        pdf = download(tmp) if args.download else Path(args.pdf)
        w, h = convert(pdf, args.out, args.quality)
    print(f"{args.out}: {w}x{h} px, {Path(args.out).stat().st_size / 1e6:.2f} MB")


if __name__ == "__main__":
    sys.exit(main())
