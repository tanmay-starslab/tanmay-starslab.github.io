"""Build the common glyph files from the original WOFF2s (pip install 'fonttools[woff]')."""
import re
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

FONTS = Path(__file__).resolve().parents[1] / "assets/fonts"
# Match the fast faces in snapfolio-astro.css. The originals still serve
# uncommon characters, including Latin Extended and polytonic Greek.
LATIN = set(range(256)) | set(range(0x2010, 0x2030))
GREEK = set(map(ord, "ΑΒΓΔΛΣαβγδλσ"))


def css_range(font):
    css = (FONTS.parent / "css/snapfolio-astro.css").read_text(encoding="utf-8")
    rule = css.split(f"/{font.name})", 1)[1].split("}", 1)[0]
    chars = set()
    for first, last in re.findall(r"U\+([0-9A-F]+)(?:-([0-9A-F]+))?", rule):
        chars.update(range(int(first, 16), int(last or first, 16) + 1))
    return chars


def build(name, characters):
    source = FONTS / f"plate-{name}.woff2"
    target = FONTS / f"plate-{name}-common.woff2"
    font = TTFont(source, recalcTimestamp=False)
    original = set(font.getBestCmap())
    expected = characters & original
    # A missing range silently falls back to a different typeface in the browser.
    assert css_range(target) & original == expected, target
    assert original - expected <= css_range(source), source
    options = subset.Options()
    options.layout_features = ["*"]  # Keep small caps, numeral styles and optical features.
    cutter = subset.Subsetter(options)
    cutter.populate(unicodes=expected)
    cutter.subset(font)
    font.save(target)
    result = TTFont(target)
    assert set(result.getBestCmap()) == expected, name
    print(target.name, target.stat().st_size)


if __name__ == "__main__":
    for face in ("display", "text"):
        build(face, LATIN)
        build(face + "-greek", GREEK)
    build("mono", LATIN | GREEK)
