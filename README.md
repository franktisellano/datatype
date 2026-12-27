# Datatype

**A variable OpenType font that turns text into inline charts.**

Datatype uses OpenType ligature substitution to transform simple text expressions like `{b:30,70,50,90}` into visual charts—no JavaScript required.

[**View Specimen Site →**](https://franktisellano.github.io/datatype/)

---

## Features

- **Bar charts**: `{b:-30,20,70,-10}` — up to 20 values
- **Sparklines**: `{l:-40,20,-10,80}` — up to 20 points
- **Pie charts**: `{p:75}` — single percentage

**Variable font axes:**
- **Width (wdth)**: 50–150 — controls spacing (default: 100)
- **Weight (wght)**: 100–900 — controls line thickness (default: 400)

---

## Quick Start

### Web (Recommended)

```html
<!DOCTYPE html>
<html>
<head>
  <style>
    @font-face {
      font-family: 'Datatype';
      src: url('Datatype.woff2') format('woff2');
      font-weight: 100 900;
      font-stretch: 50% 150%;
    }

    .chart {
      font-family: 'Datatype', sans-serif;
      font-variation-settings: 'wdth' 100, 'wght' 400;
    }
  </style>
</head>
<body>
  <p>
    Sales this quarter
    <span
      class="chart"
      role="img"
      aria-label="Sparkline, 6 points, values from left to right: 20, 45, 60, 55, 80, 95"
    >{l:20,45,60,55,80,95}</span>
    are up significantly.
  </p>
</body>
</html>
```

### Desktop Applications

1. Download font files from [Releases](https://github.com/franktisellano/datatype/releases)
2. Install TTF files:
   - **macOS**: Copy to `~/Library/Fonts/`
   - **Windows**: Copy to `C:\Windows\Fonts\`
   - **Linux**: Copy to `~/.local/share/fonts/`
3. Use in any application that supports OpenType ligatures

**Note:** Enable ligatures/contextual alternates in your application:
- Adobe apps: Character panel → OpenType → Ligatures

---

## Accessibility

Because Datatype renders charts as OpenType ligatures over raw text (e.g. `{b:30,70,50,90}`), screen readers will read the raw syntax unless you provide an accessible alternative. Wrap each chart expression with `role="img"` and a descriptive `aria-label`:

```html
<span
  class="chart"
  role="img"
  aria-label="Bar chart, 4 columns, values from left to right: 30, 70, 50, 90"
>{b:30,70,50,90}</span>
```

An optional zero-dependency JavaScript helper (`docs/datatype-a11y.js`) is included if you want to generate labels or annotate `.chart` elements automatically:

```js
const { formatChartLabel, enhanceCharts, renderAccessibleChart } = require('./docs/datatype-a11y.js');

formatChartLabel('{b:30,70,50,90}');
// "Bar chart, 4 columns, values from left to right: 30, 70, 50, 90"

formatChartLabel('{p:65}');
// "Pie chart, value is 65%"
```

See the [Integration Guide](https://franktisellano.github.io/datatype/integrations.html#accessibility) for browser and framework examples.

---

## Syntax Reference

Bar charts and sparklines accept one to three digits per value, with an
optional minus sign. Leading zeros are ignored. For example, `-05` means
`-5`, and `-0` behaves like `0` without changing the chart scale.

### Bar Charts

```
{b:value,value,value,...}
```

- **Values**: -100–100
- **Count**: Up to 20 bars
- **Example**: `{b:-60,-20,0,45,100}`
- If any value is negative, the chart uses a centred signed scale. Existing
  positive-only charts retain their original 0–100 scale.

### Sparklines

```
{l:value,value,value,...}
```

- **Values**: -100–100
- **Count**: Up to 20 points
- **Example**: `{l:-80,-25,30,-10,75}`
- If any value is negative, zero moves to the vertical midpoint. Existing
  positive-only sparklines retain their original 0–100 scale.

### Pie Charts

```
{p:value}
```

- **Value**: 0–100 (percentage without leading zeros)
- **Single value** showing percentage filled
- **Example**: `{p:62}`

---

## Building from Source

### Prerequisites

- Python 3.9 or later
- pip

### Install Dependencies

```bash
pip install -r requirements.txt
```

### Build Fonts

```bash
# Build variable font + 15 static instances
python sources/build.py

# Development mode (faster, builds only default variant)
python sources/build.py --dev
```

### Development Server

```bash
# Start dev server with live preview
make dev

# Or manually:
python dev/server.py
# Open http://localhost:8080
```

**Output:**
- `fonts/variable/Datatype[wdth,wght].ttf` — Variable font (TTF, 4.0MB)
- `fonts/variable/Datatype[wdth,wght].woff2` — Variable font (WOFF2, 73KB)
- `fonts/ttf/` — 15 static TTF instances
- `fonts/webfonts/` — 15 static WOFF2 instances

---

## Font Specifications

### Variable Axes

| Axis | Tag | Min | Default | Max |
|------|-----|-----|---------|-----|
| Width | wdth | 50 | 100 | 150 |
| Weight | wght | 100 | 400 | 900 |

### Named Instances

15 static font combinations (9 standard + 6 custom width variants):

**Standard Weight Instances (wdth=100):**
| Instance | Width | Weight |
|----------|-------|--------|
| Thin | 100 | 100 |
| ExtraLight | 100 | 200 |
| Light | 100 | 300 |
| Regular | 100 | 400 |
| Medium | 100 | 500 |
| SemiBold | 100 | 600 |
| Bold | 100 | 700 |
| ExtraBold | 100 | 800 |
| Black | 100 | 900 |

**Custom Width Combinations:**
| Instance | Width | Weight | Use Case |
|----------|-------|--------|----------|
| Thin UltraCondensed | 50 | 100 | Minimal sparklines |
| Light Condensed | 75 | 300 | Space-efficient |
| SemiBold Condensed | 75 | 600 | Dense dashboards |
| Medium Expanded | 125 | 500 | Readable charts |
| Light ExtraExpanded | 150 | 300 | Maximum spacing |
| Black ExtraExpanded | 150 | 900 | Maximum impact |

### Technical Details

- **Format**: OpenType variable font (TTF/WOFF2)
- **Features**: Contextual Alternates (`calt`), Standard Ligatures (`liga`)
- **Glyph count**: 41,397 (per master, 9 masters total)
- **File size**: 3.3 MiB (TTF) / 251 KiB (WOFF2)
- **Unicode coverage**: Google Fonts Latin Core

---

## Browser Support

**Variable fonts:**
- Chrome 62+
- Firefox 62+
- Safari 11+
- Edge 17+

**Ligature substitution:**
- All modern browsers with OpenType feature support

---

## Project Structure

```
datatype/
├── sources/                # Python build scripts
│   ├── build.py           # Main build script
│   ├── config.py          # Font parameters & scales
│   ├── font_builder.py    # FontTools assembly
│   └── glyphs/            # Glyph drawing modules
├── docs/                   # Specimen website (GitHub Pages)
├── dev/                    # Development server
├── fonts/                  # Generated fonts
│   ├── variable/          # Variable font files
│   ├── ttf/               # Static TTF instances
│   └── webfonts/          # Static WOFF2 instances
├── OFL.txt                 # SIL Open Font License 1.1
└── NOTICE.txt              # Third-party font attribution
```

---

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for development guidelines.

**Quick contribution workflow:**
1. Fork the repository
2. Create a feature branch (`git checkout -b feature/my-feature`)
3. Make your changes
4. Test thoroughly (`python sources/build.py`)
5. Submit a pull request

---

## License

This Font Software is licensed under the **SIL Open Font License, Version 1.1**.

See [OFL.txt](OFL.txt) for full license text.

---

## Credits

**Design & Development**: [Frank Tisellano](https://github.com/franktisellano)

**Latin glyph outlines**: Derived from [IBM Plex Mono](https://github.com/IBM/plex)

**Built with**: [fontTools](https://github.com/fonttools/fonttools)

---

## Links

- [**Specimen Site**](https://franktisellano.github.io/datatype/) — Interactive examples and documentation
- [**Integration Guide**](https://franktisellano.github.io/datatype/integrations.html) — Framework setup and usage tips
- [**Releases**](https://github.com/franktisellano/datatype/releases) — Download font files
- [**Issues**](https://github.com/franktisellano/datatype/issues) — Report bugs or request features

---

## Thanks

Huge thanks to @emmamarichal and @davelab6 for their guidance (and for Emma's beautiful proofs page!)

---

Made with ❤️ by Frank Tisellano
