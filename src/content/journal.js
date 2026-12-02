/**
 * The book's covers: Saad's journal.
 *
 * Set in type on the covers (webgl/stage/journal/coverArt.js), with a few
 * stickers the reader can peel off and put back anywhere on the book
 * (webgl/stage/journal/Stickers.js); the coin sits in the middle of the
 * front, in a ring pressed into the cover for it. Everything here is Saad's
 * own: his name, his lines from the site, his city, his face. Few things, set
 * well.
 *
 * Places: `u` across the cover as it is seen (0 its left → 1 its right, the
 * middle of the cover if left out), `v` down it (0 the top → 1 the bottom);
 * `side` 'front' or 'back'. A sticker moved by a reader stays where they put
 * it for the rest of the visit; the page loaded again, they are all back here.
 */
export const JOURNAL = {
  /**
   * The type on the covers. `style`: 'mark' (the SAADi face), 'serif' (DM
   * Serif Display), 'caps' (small capitals, spaced) or 'body'. `size` in px
   * of a cover 1536 wide, which shows about 330 px wide on a laptop (a fifth
   * of it on screen), so nothing smaller than about 40 here. `finish`: 'foil'
   * (gold), 'blind' (pressed into the leather, no ink) or 'ink' (cream);
   * `dim` a little quieter. `under`: hidden under that sticker until it is
   * peeled. `link: 'email'`: clicked, it offers to write to Saad or copy his
   * address (components/work/EmailCard.jsx).
   */
  type: [
    { side: 'front', v: .14, text: 'SAADi', style: 'mark', size: 236, finish: 'foil' },
    { side: 'front', v: .19, text: 'Field notes · vol. ∞', style: 'caps', size: 46, finish: 'foil' },
    { side: 'front', v: .912, text: 'Saad Aziz', style: 'serif', size: 92, finish: 'foil' },
    { side: 'front', v: .948, text: 'Creative developer', style: 'caps', size: 48, finish: 'ink', dim: true },

    { side: 'front', u: .31, v: .655, text: 'You found it.', style: 'serif', size: 96, finish: 'ink', under: 'polaroid' },
    { side: 'front', u: .31, v: .7, text: 'Let’s build', style: 'body', size: 58, finish: 'ink', under: 'polaroid' },
    { side: 'front', u: .31, v: .73, text: 'something together.', style: 'body', size: 58, finish: 'ink', under: 'polaroid' },
    { side: 'front', u: .31, v: .78, text: 'saad.azieiz@gmail.com', style: 'body', size: 50, finish: 'foil', under: 'polaroid', link: 'email' },

    { side: 'back', v: .11, text: 'If found, please return to', style: 'caps', size: 48, finish: 'ink', dim: true },
    { side: 'back', v: .175, text: 'Saad Aziz', style: 'serif', size: 150, finish: 'foil' },
    { side: 'back', v: .222, text: 'saad.azieiz@gmail.com', style: 'body', size: 58, finish: 'ink', link: 'email' },
    { side: 'back', v: .252, text: 'Islamabad, Pakistan', style: 'body', size: 50, finish: 'ink', dim: true },
    { side: 'back', v: .39, text: 'I build interactive', style: 'serif', size: 104, finish: 'ink' },
    { side: 'back', v: .44, text: '3D websites, from', style: 'serif', size: 104, finish: 'ink' },
    { side: 'back', v: .49, text: 'the model to the code.', style: 'serif', size: 104, finish: 'ink' },
    { side: 'back', v: .95, text: 'SAADi · field notes', style: 'caps', size: 46, finish: 'ink', dim: true },
  ],

  /**
   * The stickers: 'polaroid' (the portrait, `caption` under it), 'hat' (the
   * straw hat off the S), 'islamabad' (a stamp from his city: the Faisal
   * Mosque under the Margalla Hills), 'truck' (Rawalpindi's truck art),
   * 'chai', 'flag' (Pakistan's), 'hello' (a name tag) and 'tool' (`tool`: what
   * he builds with); 'stamp', 'monogram' and 'star' (`text`) are there to add.
   * `size` of the cover's width; `tilt` in radians. Spread over both covers,
   * clear of the type and of the coin's ring in the middle of the front.
   */
  stickers: [
    { id: 'polaroid', kind: 'polaroid', side: 'front', u: .31, v: .73, size: .36, tilt: -.1, caption: 'that’s me.' },
    { id: 'hat', kind: 'hat', side: 'front', u: .66, v: .31, size: .27, tilt: .2 },
    { id: 'islamabad', kind: 'islamabad', side: 'front', u: .7, v: .745, size: .24, tilt: .09 },
    { id: 'flag', kind: 'flag', side: 'front', u: .25, v: .35, size: .2, tilt: -.14 },
    { id: 'blender', kind: 'tool', tool: 'Blender', side: 'front', u: .2, v: .52, size: .13, tilt: .1 },

    { id: 'truck', kind: 'truck', side: 'back', u: .27, v: .66, size: .34, tilt: -.08 },
    { id: 'chai', kind: 'chai', side: 'back', u: .77, v: .66, size: .22, tilt: .12 },
    { id: 'hello', kind: 'hello', side: 'back', u: .52, v: .82, size: .32, tilt: -.06 },
    { id: 'three', kind: 'tool', tool: 'Three.js', side: 'back', u: .2, v: .86, size: .14, tilt: -.12 },
    { id: 'figma', kind: 'tool', tool: 'Figma', side: 'back', u: .84, v: .85, size: .13, tilt: .1 },
  ],
};
