"""Tests for OpenType feature generation and glyph shaping (including Issue #5)."""

import os
import re
import subprocess
import sys
from pathlib import Path

import pytest
import uharfbuzz as hb
from fontTools.ttLib import TTFont

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT))

from sources.build import _build_feature_code  # noqa: E402

TEST_FONTS = [
    REPO_ROOT / "fonts" / "variable" / "Datatype[wdth,wght].ttf",
    REPO_ROOT / "fonts" / "ttf" / "Datatype-Bold.ttf",
    REPO_ROOT / "fonts" / "ttf" / "Datatype-Regular.ttf",
]


def _extract_feature_block(feature_code: str, tag: str) -> str:
    match = re.search(
        rf"feature\s+{re.escape(tag)}\s*\{{(.*?)\}}\s*{re.escape(tag)}\s*;",
        feature_code,
        re.DOTALL,
    )
    assert match is not None, f"Missing feature {tag} block"
    return match.group(1)


def shape(font_path: Path, text: str, features: dict | None = None) -> list[str]:
    """Shape text with the given font file and return output glyph names."""
    glyph_order = TTFont(font_path).getGlyphOrder()
    blob = hb.Blob.from_file_path(str(font_path))
    face = hb.Face(blob)
    font = hb.Font(face)

    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    hb.shape(font, buf, features or {})

    return [glyph_order[info.codepoint] for info in buf.glyph_infos]


def test_pie_lookup_in_calt_and_liga():
    """Pie ligature lookup must be registered in both liga and calt features."""
    feature_code = _build_feature_code(100)
    liga_block = _extract_feature_block(feature_code, "liga")
    calt_block = _extract_feature_block(feature_code, "calt")

    assert "lookup pie_liga;" in liga_block
    assert "lookup pie_liga;" in calt_block


@pytest.mark.parametrize("font_path", TEST_FONTS, ids=lambda p: p.name)
@pytest.mark.parametrize("value", [0, 5, 10, 75, 99, 100])
def test_pie_works_with_liga_disabled_keynote_regression(font_path: Path, value: int):
    """Issue #5: pie charts must substitute even when standard ligatures (liga) are off."""
    glyphs = shape(font_path, f"{{p:{value}}}", features={"calt": True, "liga": False})
    assert glyphs == [f"pie_{value}"]


@pytest.mark.parametrize("font_path", TEST_FONTS, ids=lambda p: p.name)
def test_keynote_mixed_textbox_with_liga_disabled(font_path: Path):
    """Issue #5: mixed pie, bar, and sparkline text must all substitute with liga=0."""
    glyphs = shape(
        font_path,
        "{p:75} {b:30,70,50,90} {l:10,50,30,80}",
        features={"calt": True, "liga": False},
    )
    assert "pie_75" in glyphs
    assert "bar_h30" in glyphs
    assert "bar_h90" in glyphs
    assert "spark_10_to_50" in glyphs
    assert "spark_p80" in glyphs
    assert "uni007B" not in glyphs


@pytest.mark.parametrize("font_path", TEST_FONTS, ids=lambda p: p.name)
def test_pie_still_works_with_liga_only(font_path: Path):
    """Pie charts must continue to work when only liga is enabled."""
    glyphs = shape(font_path, "{p:75}", features={"calt": False, "liga": True})
    assert glyphs == ["pie_75"]


@pytest.mark.parametrize("font_path", TEST_FONTS, ids=lambda p: p.name)
def test_all_pie_values_default_features(font_path: Path):
    """Every pie percentage from 0 to 100 must shape to pie_<v>."""
    glyph_order = TTFont(font_path).getGlyphOrder()
    blob = hb.Blob.from_file_path(str(font_path))
    hb_font = hb.Font(hb.Face(blob))

    for value in range(0, 101):
        buf = hb.Buffer()
        buf.add_str(f"{{p:{value}}}")
        buf.guess_segment_properties()
        hb.shape(hb_font, buf, {})
        glyphs = [glyph_order[info.codepoint] for info in buf.glyph_infos]
        assert glyphs == [f"pie_{value}"], f"Failed for {{p:{value}}} in {font_path.name}"


@pytest.mark.parametrize("font_path", TEST_FONTS, ids=lambda p: p.name)
def test_bar_and_sparkline_shaping(font_path: Path):
    """Bar charts and sparklines must produce the expected glyphs."""
    assert shape(font_path, "{b:30,70,50,90}") == [
        "bar_start",
        "bar_h30",
        "bar_sep",
        "bar_h70",
        "bar_sep",
        "bar_h50",
        "bar_sep",
        "bar_h90",
        "bar_end",
    ]
    assert shape(font_path, "{b:0}") == ["bar_start", "bar_h0", "bar_end"]
    assert shape(font_path, "{b:100}") == ["bar_start", "bar_h100", "bar_end"]
    assert shape(font_path, "{l:10,50,30,80}") == [
        "spark_start",
        "spark_10_to_50",
        "spark_sep",
        "spark_50_to_30",
        "spark_sep",
        "spark_30_to_80",
        "spark_sep",
        "spark_p80",
        "spark_end",
    ]
    assert shape(font_path, "{l:0,100}") == [
        "spark_start",
        "spark_0_to_100",
        "spark_sep",
        "spark_p100",
        "spark_end",
    ]


@pytest.mark.parametrize("font_path", TEST_FONTS, ids=lambda p: p.name)
def test_plain_text_unmodified(font_path: Path):
    """Non-chart text must not trigger chart glyph substitutions."""
    glyphs = shape(font_path, "Hello {world} 123")
    assert not any(
        g.startswith(("bar_", "spark_", "pie_")) for g in glyphs
    ), f"Unexpected chart substitution in plain text: {glyphs}"


@pytest.mark.skipif(sys.platform != "darwin", reason="CoreText only on macOS")
def test_coretext_pie_with_ligatures_disabled():
    """Issue #5: verify macOS CoreText substitutes pie charts when kCTLigatureAttributeName=0."""
    swift_code = r'''
import Foundation
import CoreText

let fontPaths = [
    "fonts/ttf/Datatype-Bold.ttf",
    "fonts/variable/Datatype[wdth,wght].ttf",
]

let cases: [(String, [String])] = [
    ("{b:-05,10}", ["bar_signed_start", "bar_signed_n5", "bar_signed_sep", "bar_signed_p10", "bar_end"]),
    ("{l:-0,100}", ["spark_start", "spark_0_to_100", "spark_sep", "spark_p100", "spark_end"]),
    ("{l:-1,0,-1}", ["spark_signed_start", "spark_49h_to_50", "spark_signed_sep", "spark_50_to_49h", "spark_signed_sep", "spark_p49h", "spark_end"]),
    ("{p:75}", ["pie_75"]),
    ("{p:0}", ["pie_0"]),
    ("{p:5}", ["pie_5"]),
    ("{p:100}", ["pie_100"]),
    ("{b:30,70,50,90}", ["bar_start", "bar_h30", "bar_sep", "bar_h70", "bar_sep", "bar_h50", "bar_sep", "bar_h90", "bar_end"]),
    ("{l:10,50,30,80}", ["spark_start", "spark_10_to_50", "spark_sep", "spark_50_to_30", "spark_sep", "spark_30_to_80", "spark_sep", "spark_p80", "spark_end"]),
]

var failures: [String] = []

for path in fontPaths {
    let url = URL(fileURLWithPath: path)
    guard let descs = CTFontManagerCreateFontDescriptorsFromURL(url as CFURL) as? [CTFontDescriptor],
          let desc = descs.first else {
        failures.append("Failed to load \(path)")
        continue
    }
    let font = CTFontCreateWithFontDescriptor(desc, 116.0, nil)
    let cgFont = CTFontCopyGraphicsFont(font, nil)
    let attrs: [CFString: Any] = [
        kCTFontAttributeName: font,
        kCTLigatureAttributeName: 0,
    ]
    for (text, expected) in cases {
        let attrStr = CFAttributedStringCreate(nil, text as CFString, attrs as CFDictionary)!
        let line = CTLineCreateWithAttributedString(attrStr)
        let runs = CTLineGetGlyphRuns(line) as! [CTRun]
        var names: [String] = []
        for run in runs {
            let count = CTRunGetGlyphCount(run)
            var glyphs = [CGGlyph](repeating: 0, count: count)
            CTRunGetGlyphs(run, CFRangeMake(0, count), &glyphs)
            for g in glyphs {
                let name = (cgFont.name(for: g) as String?) ?? "gid\(g)"
                names.append(name)
            }
        }
        if names != expected {
            failures.append("\(path) \(text): expected \(expected), got \(names)")
        }
    }
}

if !failures.isEmpty {
    for f in failures {
        fputs("FAIL: \(f)\n", stderr)
    }
    exit(1)
}
'''
    env = os.environ.copy()
    env["CLANG_MODULE_CACHE_PATH"] = "/tmp/clang-cache"
    env["SWIFT_MODULE_CACHE_PATH"] = "/tmp/swift-cache"

    result = subprocess.run(
        ["swift", "-module-cache-path", "/tmp/swift-cache", "-e", swift_code],
        cwd=str(REPO_ROOT),
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode == 0, f"CoreText shaping failed:\n{result.stderr}\n{result.stdout}"


@pytest.mark.parametrize("font_path", TEST_FONTS, ids=lambda p: p.name)
@pytest.mark.parametrize("kind", ["b", "l"])
def test_chart_numbers_are_normalized_before_scale_selection(font_path, kind):
    for padded, plain in [
        ("-05,10", "-5,10"),
        ("005,-010,100", "5,-10,100"),
        ("-0,100", "0,100"),
        ("010,-000,001", "10,0,1"),
        ("-00,050,-001", "0,50,-1"),
    ]:
        assert shape(font_path, f"{{{kind}:{padded}}}") == shape(
            font_path, f"{{{kind}:{plain}}}"
        )
    # A minus in the last allowed position must still affect the first value.
    text = "{" + kind + ":" + "100," * 19 + "-1}"
    glyphs = shape(font_path, text)
    assert glyphs[0] == ("bar_signed_start" if kind == "b" else "spark_signed_start")
    assert glyphs[-2] == ("bar_signed_n1" if kind == "b" else "spark_p49h")


@pytest.mark.parametrize("font_path", TEST_FONTS, ids=lambda p: p.name)
def test_adjacent_signed_sparkline_values_remain_distinct(font_path):
    for data, segments in [
        ("-1,0,1", ["spark_49h_to_50", "spark_50_to_50h", "spark_p50h"]),
        ("-1,0,-1", ["spark_49h_to_50", "spark_50_to_49h", "spark_p49h"]),
        ("-100,-99,-98", ["spark_0_to_0h", "spark_0h_to_1", "spark_p1"]),
    ]:
        assert shape(font_path, "{l:" + data + "}")[1::2] == segments
