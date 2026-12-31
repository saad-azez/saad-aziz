# SAADi Display

The typeface of the name on the first screen, drawn for this site: high-contrast, with bracketed serifs.
`public/fonts/SAADiDisplay-Regular.otf` is an installable OpenType font with S, A, D, i, a lowercase a and a space. It is a
logo's typeface, not a whole alphabet. [`saadi-font-specimen.html`](saadi-font-specimen.html) shows it as plain text.

## Changing it

- Edit the outlines and widths in `assets/fonts/saadi-display.glyphs.json` (SVG paths, capitals 70 units high, Y downwards),
  then run `npm run font`. It makes the font and the outlines the 3D word is cut from. It needs Python and fontTools.
- Or edit the font itself in a font editor and run `npm run wordmark`. A later `npm run font` overwrites those edits.

## In 3D

`src/webgl/hero/WordmarkScene.js` loads the outlines (`saadi.typeface.json`) with Three.js's `FontLoader` and gives each letter
its own bevelled geometry. The font holds the shapes; the scene sets the depth, the bevel, the materials and the spacing. The
dot of the i is not part of the letter: it is the coin.
