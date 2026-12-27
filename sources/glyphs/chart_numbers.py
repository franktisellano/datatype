"""Shared OpenType parsing for bar and sparkline values."""


def number_lookups(prefix, trigger, limit):
    """Scope substitutions to chart text, then choose the scale after normalization."""
    p = prefix
    ascii_digits = " ".join(f"uni003{i}" for i in range(10))
    digits = " ".join(f"{p}_d{i}" for i in range(10))
    negative = " ".join(f"{p}_nd{i}" for i in range(10))
    signed = " ".join(f"{p}_sd{i}" for i in range(10))
    lines = [
        f"@{p}_digits = [{digits}];",
        f"@{p}_boundary = [{p}_start {p}_sep {p}_negative];",
        f"@{p}_ctx = [@{p}_boundary @{p}_digits];",
        f"@{p}_scan = [@{p}_digits {p}_sep];",
        f"@{p}_positive = [{p}_signed_start {p}_signed_sep {signed}];",
        f"@{p}_minus = [{p}_negative {negative}];",
        f"lookup {p}_open {{",
        f"  sub uni007B {trigger} uni003A by {p}_start;",
        f"}} {p}_open;",
        f"lookup {p}_propagate {{",
        f"  sub @{p}_ctx [{ascii_digits}]' by @{p}_digits;",
        f"  sub @{p}_ctx uni002C' by {p}_sep;",
        f"  sub @{p}_ctx uni002D' by {p}_negative;",
        f"}} {p}_propagate;",
    ]

    # Strip padding only at the beginning of a number, never inside 100.
    # Longest ligature wins, so 005 and 05 both become 5 in one pass.
    lines.append(f"lookup {p}_unpad {{")
    for i in range(10):
        lines.append(f"  sub {p}_d0 {p}_d0 {p}_d{i} by {p}_d{i};")
        lines.append(f"  sub {p}_d0 {p}_d{i} by {p}_d{i};")
    lines.extend([
        f"}} {p}_unpad;",
        f"lookup {p}_normalize {{",
        f"  sub @{p}_boundary {p}_d0' lookup {p}_unpad;",
        f"}} {p}_normalize;",
        f"lookup {p}_zero {{",
        f"  sub {p}_negative {p}_d0 by {p}_d0;",
        f"}} {p}_zero;",
        f"lookup {p}_detect_signed {{",
    ])
    # Up to three digits and a comma per preceding value.
    for distance in range((limit - 1) * 4 + 1):
        scan = f" @{p}_scan" * distance
        lines.append(f"  sub {p}_start'{scan} {p}_negative by {p}_signed_start;")
    lines.extend([
        f"}} {p}_detect_signed;",
        f"lookup {p}_signed_propagate {{",
        f"  sub @{p}_positive @{p}_digits' by [{signed}];",
        f"  sub @{p}_minus @{p}_digits' by [{negative}];",
        f"  sub [@{p}_positive @{p}_minus] {p}_sep' by {p}_signed_sep;",
        f"}} {p}_signed_propagate;",
    ])
    return "\n".join(lines)
