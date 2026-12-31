# Brand: Porcelain & Wine

A warm mineral ground, porcelain by day and graphite by night, with one muted wine accent.

Every colour is declared once, in [`src/brand/tokens.css`](../src/brand/tokens.css). The page reads them as `var(--…)`; the 3D reads
the same ones through [`src/brand/palette.js`](../src/brand/palette.js), and again when day turns to night.

It is day or night on the page as it is in Islamabad, not as the reader's device is set. The lamp's cord overrules it, and the
choice is remembered.

## Colour

### Ground

| Token | Day | Night | For |
| --- | --- | --- | --- |
| `--ground` | `#f2efeb` | `#19151c` | The page, and the canvas behind the 3D |
| `--ground-raise` | `#f8f5f1` | `#231c26` | Anything that sits above the ground |
| `--ground-glow` | `#faf7f3` | `#28212c` | The lit middle of the backdrop (3D only) |
| `--ground-edge` | `#e5dfdb` | `#100d13` | The corners of the backdrop (3D only) |

### Ink

| Token | Day | Night | For |
| --- | --- | --- | --- |
| `--ink` | `#25202a` | `#f3ecee` | Display type and main text |
| `--ink-2` | `#625964` | `#bdb0ba` | Body copy |
| `--ink-3` | `#827983` | `#91818e` | Labels and small notes |
| `--rule` | `#d7cdd0` | `#40343e` | Hairlines and dividers |

### Accent

| Token | Day | Night | For |
| --- | --- | --- | --- |
| `--accent` | `#87475a` | `#dba8b9` | The signal: labels, small highlights, edges |
| `--glow` | `#dba8b9` | `#87475a` | The ring’s writing, alight (3D only) |
| `--glow-spill` | `#87475a` | `#dba8b9` | The light it throws (3D only) |

### Figure: the 3D word

| Token | Day | Night | For |
| --- | --- | --- | --- |
| `--figure` | `#302630` | `#e9dfe5` | The lit faces of the letters |
| `--figure-shade` | `#17131c` | `#4b3545` | Their sides that face down |
| `--figure-sky` | `#625365` | `#927b8d` | Their sides that face up |
| `--figure-bounce` | `#b7a3ab` | `#8b6b7c` | Light thrown up off the ground |
| `--figure-highlight` | `#a998a2` | `#ffffff` | The glint |

### Materials

| Token | Day | Night | For |
| --- | --- | --- | --- |
| `--book-board` | `#733d49` | `#733d49` | The boards of the book |
| `--book-spine` | `#512b3c` | `#512b3c` | Its spine |
| `--book-paper` | `#f2efeb` | `#f2efeb` | The paper inside |

## Type

| Token | Typeface | For |
| --- | --- | --- |
| `--font-display` | Aminute | Display type |
| `--font-editorial` | DM Serif Display | Headlines |
| `--font-body` | Manrope | Everything that is read |
| `--font-hand` | Caveat | What is written by hand on the page |

The name on the first screen has [a typeface of its own](saadi-font.md). Sizes are the `--step-*` tokens: they grow with the
screen, and still answer to the reader's own text size.
