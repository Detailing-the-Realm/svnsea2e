"""Convert the Carte della Sorte images from the extracted JPEGs to WebP, for the shipped system.

Usage (from the repo root, after tools/extract-sorte-cards.py):
    python tools/convert-sorte-webp.py

Writes public/assets/cards/sorte/<id>.webp (quality 90) and back.webp, points src/card/sorte-manifest.json
at them, and removes the JPEG and PNG copies from public/. The JPEGs can be regenerated from the PDF.
"""

import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
MANIFEST = ROOT / "src" / "card" / "sorte-manifest.json"
QUALITY = 90


def to_webp(source: Path, target: Path) -> None:
    with Image.open(source) as image:
        image.convert("RGB").save(target, "WEBP", quality=QUALITY, method=6)


def main() -> None:
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    for card in manifest["cards"]:
        source = PUBLIC / card["file"]
        if source.suffix != ".jpg":
            raise SystemExit(f"{card['file']} is not a JPEG: run this script once, on the extracted files")
        to_webp(source, source.with_suffix(".webp"))
        card["file"] = card["file"][:-4] + ".webp"
        source.unlink()

    back_png = PUBLIC / manifest["back"]
    to_webp(back_png, back_png.with_suffix(".webp"))
    manifest["back"] = manifest["back"][:-4] + ".webp"
    back_png.unlink()

    missing = [c["file"] for c in manifest["cards"] if not (PUBLIC / c["file"]).exists()]
    if missing:
        raise SystemExit(f"missing after conversion: {missing[:3]}")
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"converted {len(manifest['cards'])} cards and the back to WebP q{QUALITY}")


if __name__ == "__main__":
    main()
