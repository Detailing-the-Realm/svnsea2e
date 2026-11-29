"""Extract the Carte della Sorte deck from the 7th Sea 2e PDF into the system's assets.

Usage (from the repo root):
    python tools/extract-sorte-cards.py "<path to PDF>" "<path to back PNG>"

Writes:
    public/assets/cards/sorte/<id>.jpg   the embedded JPEG of each page, byte for byte (no recompression)
    public/assets/cards/sorte/back.png   the card back, copied as-is
    src/card/sorte-manifest.json         page -> id, name, arcana, suit, rank, sort, file

The card name comes from the text layer of each page. The script refuses to write anything
unless the deck has 22 Arcani (pages 1-22) and 4 suits x 14 minor cards (pages 23-78),
with no duplicate names and one 898x1488 JPEG per page.
"""

import json
import re
import shutil
import sys
from pathlib import Path

import pymupdf  # PyMuPDF

ROOT = Path(__file__).resolve().parent.parent
OUT_IMG = ROOT / "public" / "assets" / "cards" / "sorte"
OUT_MANIFEST = ROOT / "src" / "card" / "sorte-manifest.json"

EXPECTED_SIZE = (898, 1488)
MAJOR_COUNT = 22
MINOR_SUITS = ["coins", "cups", "swords", "wands"]
RANKS = ["ace", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
         "dame", "knight", "queen", "king"]
MINOR_RE = re.compile(
    r"^(" + "|".join(r.upper() for r in RANKS) + r") OF (" + "|".join(s.upper() for s in MINOR_SUITS) + r")$"
)


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def card_name(page) -> str:
    lines = [line.strip() for line in page.get_text().splitlines() if line.strip()]
    if len(lines) != 1:
        raise SystemExit(f"page {page.number + 1}: expected one name line, got {lines!r}")
    return lines[0]


def describe(index: int, name: str) -> dict:
    """index is the 0-based page index; the canonical sort is the page order."""
    if index < MAJOR_COUNT:
        if MINOR_RE.match(name):
            raise SystemExit(f"page {index + 1}: minor card '{name}' found in the Arcani range")
        return {"id": f"major-{index:02d}-{slug(name)}", "name": name.title(), "arcana": "major",
                "suit": None, "rank": None, "rankIndex": None}
    match = MINOR_RE.match(name)
    if not match:
        raise SystemExit(f"page {index + 1}: '{name}' is not a minor card")
    rank, suit = match.group(1).lower(), match.group(2).lower()
    rank_index = RANKS.index(rank) + 1
    return {"id": f"{suit}-{rank_index:02d}-{rank}", "name": name.title(), "arcana": "minor",
            "suit": suit, "rank": rank, "rankIndex": rank_index}


def main(pdf_path: str, back_path: str) -> None:
    doc = pymupdf.open(pdf_path)
    if doc.page_count != MAJOR_COUNT + len(MINOR_SUITS) * len(RANKS):
        raise SystemExit(f"expected 78 pages, found {doc.page_count}")

    entries, images = [], []
    for index in range(doc.page_count):
        page = doc[index]
        entry = describe(index, card_name(page))
        entry = {"page": index + 1, **entry, "sort": index, "file": f"assets/cards/sorte/{entry['id']}.jpg"}
        entries.append(entry)

        page_images = page.get_images(full=True)
        if len(page_images) != 1:
            raise SystemExit(f"page {index + 1}: expected one image, found {len(page_images)}")
        xref, width, height = page_images[0][0], page_images[0][2], page_images[0][3]
        if (width, height) != EXPECTED_SIZE:
            raise SystemExit(f"page {index + 1}: image is {width}x{height}, expected {EXPECTED_SIZE}")
        image = doc.extract_image(xref)
        if image["ext"] != "jpeg":
            raise SystemExit(f"page {index + 1}: embedded image is {image['ext']}, expected jpeg")
        images.append((entry, image["image"]))

    ids = [e["id"] for e in entries]
    names = [e["name"] for e in entries]
    if len(set(ids)) != len(ids) or len(set(names)) != len(names):
        raise SystemExit("duplicate card id or name in the deck")
    if sum(e["arcana"] == "minor" for e in entries) != len(MINOR_SUITS) * len(RANKS):
        raise SystemExit("minor card count is not 56")

    OUT_IMG.mkdir(parents=True, exist_ok=True)
    for entry, data in images:
        (ROOT / "public" / entry["file"]).write_bytes(data)
    shutil.copyfile(back_path, OUT_IMG / "back.png")

    OUT_MANIFEST.write_text(
        json.dumps({"cardCount": len(entries), "back": "assets/cards/sorte/back.png",
                    "size": {"width": EXPECTED_SIZE[0], "height": EXPECTED_SIZE[1]}, "cards": entries},
                   ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"extracted {len(entries)} cards -> {OUT_IMG} and {OUT_MANIFEST}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    main(sys.argv[1], sys.argv[2])
