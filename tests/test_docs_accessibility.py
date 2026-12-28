"""Tests for documentation and specimen site accessibility (Issue #6)."""

from html.parser import HTMLParser
from pathlib import Path
import re

REPO_ROOT = Path(__file__).resolve().parent.parent
CHART_REGEX = re.compile(r"\{(?:[bl]:-?\d+(?:,-?\d+)*|[ph]:\d+)\}")
SKIP_CONTAINER_TAGS = {"code", "pre", "script", "style"}


class _RenderedChartParser(HTMLParser):
    """Collect elements rendering Datatype chart expressions and form labels."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack: list[dict] = []
        self.rendered_charts: list[dict] = []
        self.labels_for: set[str] = set()
        self.control_ids: dict[str, str] = {}

    def _in_skip_context(self) -> bool:
        for node in self.stack:
            if node["tag"] in SKIP_CONTAINER_TAGS:
                return True
            if "code-block" in node["classes"]:
                return True
        return False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]):
        attr_map = {k: (v if v is not None else "") for k, v in attrs}
        classes = set(attr_map.get("class", "").split())
        if tag == "label" and "for" in attr_map:
            self.labels_for.add(attr_map["for"])
        if tag in {"input", "select"} and "id" in attr_map:
            self.control_ids[attr_map["id"]] = tag

        self.stack.append({
            "tag": tag,
            "attrs": attr_map,
            "classes": classes,
            "text_chunks": [],
        })

    def handle_data(self, data: str):
        if not self.stack or self._in_skip_context():
            return
        if CHART_REGEX.search(data):
            current = self.stack[-1]
            current["text_chunks"].append(data)

    def handle_endtag(self, tag: str):
        if not self.stack:
            return
        # Unwind to matching tag in case of unclosed void tags
        for idx in range(len(self.stack) - 1, -1, -1):
            if self.stack[idx]["tag"] == tag:
                node = self.stack.pop(idx)
                if node["text_chunks"]:
                    ancestors = self.stack[:]
                    self.rendered_charts.append({
                        "tag": node["tag"],
                        "attrs": node["attrs"],
                        "text": "".join(node["text_chunks"]).strip(),
                        "ancestors": [
                            {"tag": a["tag"], "attrs": a["attrs"]} for a in ancestors
                        ],
                    })
                # Keep stack tidy if void tags existed inside
                del self.stack[idx:]
                break


def _has_accessible_img_role(node_info: dict) -> bool:
    candidates = [node_info] + list(reversed(node_info["ancestors"]))
    for cand in candidates:
        attrs = cand["attrs"]
        if attrs.get("role") == "img":
            label = attrs.get("aria-label", "").strip()
            return bool(label) and not CHART_REGEX.search(label)
    return False


def test_specimen_rendered_charts_have_role_img_and_aria_label():
    """Every rendered chart in docs/index.html must expose role='img' and a clean aria-label."""
    html = (REPO_ROOT / "docs" / "index.html").read_text(encoding="utf-8")
    parser = _RenderedChartParser()
    parser.feed(html)

    assert len(parser.rendered_charts) > 0, "Expected rendered chart elements in docs/index.html"

    missing = []
    for item in parser.rendered_charts:
        if not _has_accessible_img_role(item):
            missing.append(
                f"<{item['tag']} class=\"{item['attrs'].get('class', '')}\"> {item['text']!r}"
            )

    assert not missing, (
        "Rendered charts missing role='img' + descriptive aria-label:\n"
        + "\n".join(missing)
    )


def test_specimen_form_controls_have_labels():
    """Interactive axis controls in docs/index.html must be associated with labels via 'for'."""
    html = (REPO_ROOT / "docs" / "index.html").read_text(encoding="utf-8")
    parser = _RenderedChartParser()
    parser.feed(html)

    for control_id in ("wdthSlider", "thckSlider", "axesSizeSelect"):
        assert control_id in parser.control_ids, f"Missing control #{control_id}"
        assert control_id in parser.labels_for, f"Missing <label for=\"{control_id}\">"


def test_specimen_usage_snippet_shows_accessibility_attributes():
    """The 'How to use Datatype' HTML example in docs/index.html must include role and aria-label."""
    html = (REPO_ROOT / "docs" / "index.html").read_text(encoding="utf-8")
    usage_section = html.split("<!-- How to Use -->", 1)[1]
    assert 'role="img"' in usage_section
    assert "aria-label=" in usage_section


def test_integrations_docs_cover_accessibility_and_helper():
    """docs/integrations.html must show role='img' + aria-label in examples and document datatype-a11y.js."""
    html = (REPO_ROOT / "docs" / "integrations.html").read_text(encoding="utf-8")

    # Quick Start HTML snippet
    quick_start = html.split("<h2>Quick start</h2>", 1)[1].split("<h2>Framework-specific setup</h2>", 1)[0]
    assert 'role="img"' in quick_start
    assert "aria-label=" in quick_start

    # Accessibility section + helper reference
    assert 'id="accessibility"' in html
    assert "datatype-a11y.js" in html
    assert "formatChartLabel" in html

    # Integration builder examples emit accessible attributes
    custom_integration = html.split("<h2>Building Your Own Integration</h2>", 1)[1]
    assert 'role="img"' in custom_integration
    assert "aria-label=" in custom_integration


def test_readme_documents_accessibility_and_helper():
    """README.md Quick Start must include role='img' + aria-label and document the a11y helper."""
    readme = (REPO_ROOT / "README.md").read_text(encoding="utf-8")
    quick_start = readme.split("## Quick Start", 1)[1].split("### Desktop Applications", 1)[0]
    assert 'role="img"' in quick_start
    assert "aria-label=" in quick_start

    assert "## Accessibility" in readme
    assert "datatype-a11y.js" in readme


def test_a11y_helper_file_exists():
    """The optional JS accessibility helper must exist in docs/datatype-a11y.js."""
    assert (REPO_ROOT / "docs" / "datatype-a11y.js").is_file()
