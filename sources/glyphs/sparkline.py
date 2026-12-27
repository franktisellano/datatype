"""Sparkline glyph drawing and OpenType feature generation."""

import math
from sources.glyphs.chart_numbers import number_lookups
from sources.config import (
    CHART_HEIGHT, CHART_BASELINE, SPARK_LINE_THICKNESS,
    MAX_VALUE, MAX_SPARK_DATA_POINTS, FontParams,
)

SEG_WIDTH = 200      # width of each connecting segment
POINT_WIDTH = 16     # width of the trailing endpoint (just a tiny cap, no dot)


def _height_for_value(v, max_value):
    """Convert data value to Y coordinate."""
    margin = 60
    usable = CHART_HEIGHT - 2 * margin
    if max_value == 0:
        return int(CHART_BASELINE + margin)
    return round(CHART_BASELINE + margin + usable * v / max_value)


def _signed_position(value, max_value):
    """Use half steps for odd values while retaining existing whole-step names."""
    whole, half = divmod(value + max_value, 2)
    return f"{whole}h" if half else str(whole)


def _positions(max_value):
    return [_signed_position(v, max_value) for v in range(-max_value, max_value + 1)]


def _draw_circle(pen, cx, cy, r):
    """Draw a filled circle using 8 quadratic Bezier arcs (CW winding)."""
    if r < 1:
        return
    n = 8
    pts = []
    for i in range(n):
        # Negative angles = clockwise in Y-up coords (TrueType convention)
        a0 = -2 * math.pi * i / n
        a1 = -2 * math.pi * (i + 1) / n
        mid = (a0 + a1) / 2
        half = abs(a1 - a0) / 2
        cp_r = r / math.cos(half)
        if i == 0:
            pts.append((round(cx + r * math.cos(a0)), round(cy + r * math.sin(a0))))
        pts.append((round(cx + cp_r * math.cos(mid)), round(cy + cp_r * math.sin(mid))))
        if i < n - 1:
            pts.append((round(cx + r * math.cos(a1)), round(cy + r * math.sin(a1))))
        else:
            pts.append(pts[0])  # close exactly to start (avoids float rounding mismatch)
    pen.moveTo(pts[0])
    i = 1
    while i < len(pts) - 1:
        pen.qCurveTo(pts[i], pts[i + 1])
        i += 2
    pen.closePath()


def _draw_semicircle_arc(pen, cx, cy, r, start_angle, end_point, n_arcs=4, clockwise=False):
    """Draw a 180° arc using quadratic Bezier curves.

    Sweeps from start_angle. Assumes pen is already at the arc start point.
    end_point is the exact target coordinate for the final on-curve point
    (avoids floating-point drift from trig round-trips).
    clockwise: if True, sweep CW (negative angles); if False, sweep CCW.
    """
    arc_span = -math.pi if clockwise else math.pi
    arc_angle = arc_span / n_arcs
    half = abs(arc_angle) / 2
    cp_r = r / math.cos(half)

    for i in range(n_arcs):
        a0 = start_angle + i * arc_angle
        a1 = start_angle + (i + 1) * arc_angle
        mid = (a0 + a1) / 2

        control = (round(cx + cp_r * math.cos(mid)), round(cy + cp_r * math.sin(mid)))
        if i == n_arcs - 1:
            on_curve = end_point
        else:
            on_curve = (round(cx + r * math.cos(a1)), round(cy + r * math.sin(a1)))
        pen.qCurveTo(control, on_curve)


def draw_sparkline_glyphs(glyph_data, params=None):
    """Add sparkline glyphs to glyph_data dict.

    Glyphs created:
    - spark_start: zero-width marker
    - spark_end: small padding
    - spark_sep: zero-width separator
    - spark_d0..spark_d9: intermediate digit glyphs (zero-width, never rendered)
    - spark_p0..spark_p{max_value}: round endpoint dots
    - spark_0_to_0..spark_{max}_to_{max}: stadium-shaped line segments
    """
    if params is None:
        params = FontParams()

    max_value = params.max_value
    seg_width = params.seg_width
    half_t = params.line_thickness // 2

    glyph_data["spark_start"] = (0, None)
    glyph_data["spark_end"] = (20, None)
    glyph_data["spark_sep"] = (0, None)
    glyph_data["spark_signed_start"] = (0, None)
    glyph_data["spark_signed_sep"] = (0, None)
    glyph_data["spark_negative"] = (0, None)

    # Intermediate digit glyphs (zero-width, never rendered)
    for d in range(10):
        glyph_data[f"spark_d{d}"] = (0, None)
        glyph_data[f"spark_sd{d}"] = (0, None)
        glyph_data[f"spark_nd{d}"] = (0, None)

    # Endpoint glyphs — full circle at the last data point's height
    positions = _positions(max_value)
    heights = {
        pos: _height_for_value(i, 2 * max_value)
        for i, pos in enumerate(positions)
    }
    for v, cy in heights.items():
        name = f"spark_p{v}"

        def make_cap(c_y, r):
            def draw(pen):
                _draw_circle(pen, 0, c_y, r)
            return draw

        glyph_data[name] = (params.point_width, make_cap(cy, half_t))

    def make_segment(ys, ye, sw, ht):
        def draw(pen):
            if ht < 1:
                return

            # Circle at start point
            _draw_circle(pen, 0, ys, ht)

            # Circle at end point
            _draw_circle(pen, sw, ye, ht)

            # Rectangle body connecting them
            dx = float(sw)
            dy = float(ye - ys)
            length = math.sqrt(dx * dx + dy * dy)

            nx = -dy / length
            ny = dx / length
            ox = ht * nx
            oy = ht * ny

            c1 = (round(0 - ox), round(ys - oy))
            c2 = (round(sw - ox), round(ye - oy))
            c3 = (round(sw + ox), round(ye + oy))
            c4 = (round(0 + ox), round(ys + oy))

            # Rectangle CW
            pen.moveTo(c1)
            pen.lineTo(c4)
            pen.lineTo(c3)
            pen.lineTo(c2)
            pen.closePath()
        return draw

    # Segments with the same rise share one outline. Translating it in a
    # composite keeps the 201 × 201 pairs compact across all variable masters.
    outlines = {}
    for a, start in heights.items():
        for b, end in heights.items():
            name = f"spark_{a}_to_{b}"
            rise = end - start
            if rise not in outlines:
                outlines[rise] = (name, start)
                draw = make_segment(start, end, seg_width, half_t)
            else:
                base, origin = outlines[rise]

                def draw(pen, base=base, offset=start - origin):
                    pen.addComponent(base, (1, 0, 0, 1, 0, offset))

            glyph_data[name] = (seg_width, draw)


def generate_sparkline_feature_code(max_value=100):
    """Generate OpenType feature code for sparkline substitution.

    Uses intermediate digits + combine strategy (same as bars):
    1. Ligature: {l: → spark_start
    2. Propagate chart context and normalize padded digits and negative zero
    3. Choose the signed scale if any negative values remain
    4. Combine unsigned values directly and signed values around the midpoint
    5. Close: } → spark_end
    6. Pair resolution: spark_pA spark_sep spark_pB → spark_A_to_B spark_sep spark_pB
    """
    lines = []

    # --- Glyph classes ---
    positions = _positions(max_value)
    spark_close_ctx = (
        ["spark_start", "spark_sep", "spark_signed_start", "spark_signed_sep"]
        + [f"spark_p{i}" for i in positions]
    )
    lines.append(f"@spark_close_ctx = [{' '.join(spark_close_ctx)}];")

    spark_points = [f"spark_p{i}" for i in positions]
    lines.append(f"@spark_points = [{' '.join(spark_points)}];")
    lines.append("@spark_separators = [spark_sep spark_signed_sep];")

    lines.append(number_lookups("spark", "uni006C", MAX_SPARK_DATA_POINTS))

    # --- Lookup: combine ligature (multi-digit → value) ---
    lines.append("lookup spark_combine_liga {")
    if max_value >= 100:
        lines.append("  sub spark_d1 spark_d0 spark_d0 by spark_p100;")
    for tens in range(1, 10):
        for ones in range(0, 10):
            val = tens * 10 + ones
            if val > max_value:
                break
            lines.append(f"  sub spark_d{tens} spark_d{ones} by spark_p{val};")
    lines.append("} spark_combine_liga;")
    lines.append("")

    # --- Lookup: combine single (lone intermediate → value) ---
    lines.append("lookup spark_combine_single {")
    for d in range(min(10, max_value + 1)):
        lines.append(f"  sub spark_d{d} by spark_p{d};")
    lines.append("} spark_combine_single;")
    lines.append("")

    # --- Combine signed values onto the full set of signed positions ---
    lines.append("lookup spark_signed_combine_liga {")
    if max_value >= 100:
        positive_position = _signed_position(100, max_value)
        negative_position = _signed_position(-100, max_value)
        lines.append(
            "  sub spark_sd1 spark_sd0 spark_sd0 "
            f"by spark_p{positive_position};"
        )
        lines.append(
            "  sub spark_negative spark_nd1 spark_nd0 spark_nd0 "
            f"by spark_p{negative_position};"
        )
    for tens in range(1, 10):
        for ones in range(10):
            value = tens * 10 + ones
            if value > max_value:
                break
            positive_position = _signed_position(value, max_value)
            negative_position = _signed_position(-value, max_value)
            lines.append(
                f"  sub spark_sd{tens} spark_sd{ones} "
                f"by spark_p{positive_position};"
            )
            lines.append(
                f"  sub spark_negative spark_nd{tens} spark_nd{ones} "
                f"by spark_p{negative_position};"
            )
    lines.append("} spark_signed_combine_liga;")
    lines.append("")

    lines.append("lookup spark_signed_combine_single {")
    for value in range(min(10, max_value + 1)):
        positive_position = _signed_position(value, max_value)
        negative_position = _signed_position(-value, max_value)
        lines.append(
            f"  sub spark_sd{value} by spark_p{positive_position};"
        )
        lines.append(
            f"  sub spark_negative spark_nd{value} "
            f"by spark_p{negative_position};"
        )
    lines.append("} spark_signed_combine_single;")
    lines.append("")

    # --- Lookup: close substitution ---
    lines.append("lookup spark_close_sub {")
    lines.append("  sub uni007D by spark_end;")
    lines.append("} spark_close_sub;")
    lines.append("")

    # --- Lookup: close (calt chain) ---
    lines.append("lookup spark_close {")
    lines.append("  sub @spark_close_ctx uni007D' lookup spark_close_sub;")
    lines.append("} spark_close;")
    lines.append("")

    # --- Pair resolution lookups ---
    for b in positions:
        lines.append(f"lookup spark_resolve_to_{b} useExtension {{")
        for a in positions:
            lines.append(f"  sub spark_p{a} by spark_{a}_to_{b};")
        lines.append(f"}} spark_resolve_to_{b};")
        lines.append("")

    # --- Pair resolution chain ---
    lines.append("lookup spark_resolve_pairs {")
    for b in positions:
        lines.append(
            f"  sub @spark_points' lookup spark_resolve_to_{b} "
            f"@spark_separators spark_p{b};"
        )
    lines.append("} spark_resolve_pairs;")
    lines.append("")

    return "\n".join(lines)
