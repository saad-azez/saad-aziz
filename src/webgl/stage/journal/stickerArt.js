import { TEXTURE_CANVAS } from '../../../lib/device.js';
import portrait from '../../../assets/portrait-aside.jpeg';
import letters from '../../../assets/monogram-letters.svg';
import ring from '../../../assets/monogram-ring.svg';
import blender from '../../../assets/logos/brand/blender.svg';
import three from '../../../assets/logos/brand/threejs-on-light.svg';
import webflow from '../../../assets/logos/brand/webflow.svg';
import gsap from '../../../assets/logos/brand/gsap-on-light.svg';
import figma from '../../../assets/logos/brand/figma.svg';
import spline from '../../../assets/logos/brand/spline.png';


/**
 * The stickers' canvases' options. (Software drawing, willReadFrequently, was tried while they were drawn under the
 * loader; now they wait until after it (Stickers.js), and the GPU draws them faster: 42ms for all against 53ms. On a
 * phone the CPU does: lib/device TEXTURE_CANVAS.)
 */
const CANVAS = TEXTURE_CANVAS;

/**
 * The stickers' printing (JOURNAL.stickers): each drawn once onto a canvas,
 * die-cut with a white vinyl border round whatever shape it is, with a second
 * canvas saying what each part of it is made of, for the shader (R holographic
 * foil, G gloss, B metal foil), and a coarse grid of where it is solid, so a
 * sticker is only picked up by the sticker itself, never the air round it.
 *
 * Drawn at once in whatever is ready, and again (`onReady`) once the pictures
 * and the fonts have loaded.
 */

const INK = '#1d1418';
const CREAM = '#f4ecdf';
const WINE = '#733d49';
const GOLD = '#c9a15a';
const TOOLS = { Blender: blender, 'Three.js': three, Webflow: webflow, GSAP: gsap, Figma: figma, Spline: spline };

const font = (name, fallback) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

const images = new Map();
function image(src) {
  if (!images.has(src)) {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    images.set(src, img);
  }
  return images.get(src);
}
const ready = img => img?.complete && img.naturalWidth > 0;

/** A small seeded random, so every visit draws the same stickers. */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Set `text` centred on `x` at baseline `y`, spaced out by `spacing` of its size (small capitals). */
function spaced(c, text, x, y, size, spacing) {
  const widths = [...text].map(ch => c.measureText(ch).width);
  const space = spacing * size;
  const total = widths.reduce((sum, w) => sum + w, 0) + space * (widths.length - 1);
  let at = x - total / 2;
  c.textAlign = 'left';
  [...text].forEach((ch, i) => { c.fillText(ch, at, y); at += widths[i] + space; });
}

/** An image fitted inside a box of `size` round (x, y). */
function fitted(c, img, x, y, size) {
  if (!ready(img)) return;
  const s = size / Math.max(img.naturalWidth, img.naturalHeight);
  c.drawImage(img, x - img.naturalWidth * s / 2, y - img.naturalHeight * s / 2, img.naturalWidth * s, img.naturalHeight * s);
}

/** An SVG drawn in currentColor, inked in `colour`, `size` tall, centred on (x, y). */
function inked(c, img, x, y, size, colour) {
  if (!ready(img)) return;
  const w = size * img.naturalWidth / img.naturalHeight;
  const scratch = document.createElement('canvas');
  scratch.width = Math.ceil(w); scratch.height = Math.ceil(size);
  const s = scratch.getContext('2d', CANVAS);
  s.drawImage(img, 0, 0, w, size);
  s.globalCompositeOperation = 'source-in';
  s.fillStyle = colour;
  s.fillRect(0, 0, w, size);
  c.drawImage(scratch, x - w / 2, y - size / 2);
}

/** A five-pointed star centred on (x, y), its points `r` out, turned `turn` rad. */
function star(c, x, y, r, colour, turn = 0) {
  c.fillStyle = colour;
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = turn - Math.PI / 2 + i * Math.PI / 5, d = i % 2 ? r * .42 : r;
    c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  c.closePath(); c.fill();
}

/* ----- the stickers ------------------------------------------------------ */

/**
 * Each kind: its size in px (the die-cut border is added round it), `art`
 * drawing it, and `finish` painting what it is made of (defaults to gloss
 * vinyl all over).
 */
const KINDS = {
  /** The portrait, as a polaroid: the photo glossy, the frame matte card, the caption in marker. */
  polaroid: {
    size: [440, 530],
    art(c, spec) {
      c.fillStyle = '#fbfaf6';
      c.fillRect(0, 0, 440, 530);
      const img = image(portrait);
      c.fillStyle = '#2a2226';
      c.fillRect(26, 26, 388, 388);
      if (ready(img)) {
        // Head and shoulders: the picture is 960 × 1280, the face left of its middle and above it.
        const side = img.naturalWidth * .625, sx = img.naturalWidth * .135, sy = img.naturalHeight * .195;
        c.drawImage(img, sx, sy, side, side, 26, 26, 388, 388);
        // A little warmth and fade, as an instant print has.
        c.fillStyle = 'rgba(255, 214, 170, .08)';
        c.fillRect(26, 26, 388, 388);
      }
      c.fillStyle = INK;
      c.textAlign = 'center';
      c.font = `400 58px ${font('--font-editorial', 'serif')}`;
      c.fillText(spec.caption ?? '', 220, 492);
    },
    finish(c) {
      c.fillStyle = 'rgb(0, 60, 0)';
      c.fillRect(0, 0, 440, 530);
      c.fillStyle = 'rgb(0, 255, 0)';
      c.fillRect(26, 26, 388, 388);
    },
  },

  /** The SA coin: holographic foil, the monogram printed on it in ink. */
  monogram: {
    size: [300, 300],
    art(c) {
      const g = c.createLinearGradient(0, 0, 300, 300);
      g.addColorStop(0, '#d9cfe6'); g.addColorStop(.5, '#f3ead8'); g.addColorStop(1, '#cfe3e1');
      c.fillStyle = g;
      c.beginPath(); c.arc(150, 150, 150, 0, Math.PI * 2); c.fill();
      inked(c, image(ring), 150, 150, 236, INK);
      inked(c, image(letters), 150, 150, 236, INK);
    },
    finish(c) {
      c.fillStyle = 'rgb(255, 255, 0)';
      c.beginPath(); c.arc(150, 150, 150, 0, Math.PI * 2); c.fill();
    },
  },

  /** The straw hat off the S: crown, red band, wide brim, straw, an ink line round it. */
  hat: {
    size: [420, 290],
    art(c) {
      const random = seeded(21);
      c.save();
      c.translate(210, 150);
      const s = 190;
      const straw = '#ecc86a', shade = '#c9a146', band = '#c3283a';
      const brim = () => { c.beginPath(); c.ellipse(0, s * .22, s * 1.05, s * .36, 0, 0, Math.PI * 2); };
      const crown = () => {
        c.beginPath();
        c.moveTo(-s * .55, s * .16);
        c.bezierCurveTo(-s * .6, -s * .62, s * .6, -s * .62, s * .55, s * .16);
        c.closePath();
      };
      brim(); c.fillStyle = straw; c.fill();
      c.save(); brim(); c.clip();
      c.strokeStyle = shade; c.lineWidth = 3;
      for (let i = 0; i < 70; i++) {
        const t = random() * Math.PI * 2;
        c.beginPath();
        c.moveTo(Math.cos(t) * s * .58, s * .22 + Math.sin(t) * s * .2);
        c.lineTo(Math.cos(t) * s * 1.02, s * .22 + Math.sin(t) * s * .35);
        c.stroke();
      }
      c.restore();
      crown(); c.fillStyle = straw; c.fill();
      c.save(); crown(); c.clip();
      c.fillStyle = band; c.fillRect(-s, -s * .04, s * 2, s * .2);
      c.strokeStyle = shade; c.lineWidth = 3;
      for (let i = -s; i < s; i += 15) { c.beginPath(); c.moveTo(i, -s * .6); c.lineTo(i + s * .12, -s * .05); c.stroke(); }
      c.restore();
      c.strokeStyle = INK; c.lineWidth = 7; c.lineJoin = 'round';
      brim(); c.stroke();
      crown(); c.stroke();
      c.restore();
    },
  },

  /** A postage stamp from home: perforated, the Margalla Hills over Islamabad, where it is. */
  stamp: {
    size: [300, 360],
    art(c) {
      // Perforations: the paper with half circles bitten out all round.
      c.fillStyle = '#fbf6ec';
      c.fillRect(0, 0, 300, 360);
      c.globalCompositeOperation = 'destination-out';
      for (let x = 10; x < 300; x += 20) { c.beginPath(); c.arc(x, 0, 7, 0, Math.PI * 2); c.arc(x, 360, 7, 0, Math.PI * 2); c.fill(); }
      for (let y = 10; y < 360; y += 20) { c.beginPath(); c.arc(0, y, 7, 0, Math.PI * 2); c.arc(300, y, 7, 0, Math.PI * 2); c.fill(); }
      c.globalCompositeOperation = 'source-over';
      // The picture: a dusk sky, the hills, the city's lights.
      const g = c.createLinearGradient(0, 30, 0, 250);
      g.addColorStop(0, '#2f3f63'); g.addColorStop(.6, '#b86b5f'); g.addColorStop(1, '#f0b77a');
      c.fillStyle = g;
      c.fillRect(26, 26, 248, 230);
      const hills = (base, amp, colour, seed) => {
        const random = seeded(seed);
        c.fillStyle = colour;
        c.beginPath(); c.moveTo(26, 256);
        for (let x = 26; x <= 274; x += 8) c.lineTo(x, base - Math.sin(x / 38 + seed) * amp - random() * amp * .35);
        c.lineTo(274, 256); c.closePath(); c.fill();
      };
      hills(168, 26, '#5b4a66', 3);
      hills(206, 18, '#3a2e44', 7);
      const random = seeded(5);
      c.fillStyle = '#ffd98a';
      for (let i = 0; i < 40; i++) c.fillRect(30 + random() * 240, 218 + random() * 34, 2.5, 2.5);
      c.fillStyle = '#fff4d6';
      c.beginPath(); c.arc(214, 88, 14, 0, Math.PI * 2); c.fill();
      c.strokeStyle = WINE; c.lineWidth = 3; c.strokeRect(26, 26, 248, 230);
      c.fillStyle = WINE;
      c.textAlign = 'center';
      c.font = `400 66px ${font('--font-editorial', 'serif')}`;
      c.fillText('Pakistan', 150, 326);
    },
    finish(c) {
      c.fillStyle = 'rgb(0, 40, 0)';
      c.fillRect(0, 0, 300, 360);
      c.fillStyle = 'rgb(0, 140, 0)';
      c.fillRect(26, 26, 248, 230);
    },
  },

  /**
   * A postage stamp from his city, engraved: one green ink on tan paper, as the old stamps were printed. The Faisal
   * Mosque between two of its pencil minarets, every surface laid in fine hatching (the sky in long wavering lines,
   * the hall's facets each at its own angle, the hills and the water), under the name in both scripts, with
   * flourishes at the corners and the value panel at the foot.
   */
  islamabad: {
    size: [320, 430],
    art(c) {
      const PAPER = '#d8b878', GREEN = '#103d27';
      const W = 320, H = 430;
      c.fillStyle = PAPER;
      c.fillRect(0, 0, W, H);
      // The perforations, bitten out all round.
      c.globalCompositeOperation = 'destination-out';
      for (let x = 8; x < W; x += 16) { c.beginPath(); c.arc(x, 0, 5.5, 0, Math.PI * 2); c.arc(x, H, 5.5, 0, Math.PI * 2); c.fill(); }
      for (let y = 8; y < H; y += 16) { c.beginPath(); c.arc(0, y, 5.5, 0, Math.PI * 2); c.arc(W, y, 5.5, 0, Math.PI * 2); c.fill(); }
      c.globalCompositeOperation = 'source-over';
      const random = seeded(31);
      // The plate: printed green, the picture cut back out of it in paper.
      const X0 = 22, Y0 = 22, X1 = W - 22, Y1 = H - 22;
      c.fillStyle = GREEN; c.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
      c.strokeStyle = PAPER; c.lineWidth = 2; c.strokeRect(X0 + 6, Y0 + 6, X1 - X0 - 12, Y1 - Y0 - 12);
      // Hatching: parallel lines at `angle` across `path`, `gap` apart, wavering by `wave`.
      const hatch = (path, angle, gap, width, wave = 0, colour = PAPER) => {
        c.save(); path(); c.clip();
        c.strokeStyle = colour; c.lineWidth = width;
        const cos = Math.cos(angle), sin = Math.sin(angle), R = 400;
        for (let d = -R; d < R; d += gap) {
          c.beginPath();
          for (let t = -R; t <= R; t += 8) {
            const w = wave ? Math.sin(t * .045 + d * .3) * wave + (random() - .5) * wave * .4 : 0;
            const x = 160 + cos * t - sin * (d + w), y = 200 + sin * t + cos * (d + w);
            if (t === -R) c.moveTo(x, y); else c.lineTo(x, y);
          }
          c.stroke();
        }
        c.restore();
      };
      // The picture's window: an arch-topped oval, the scene inside.
      const win = () => { c.beginPath(); c.roundRect(40, 116, 240, 196, [96, 96, 20, 20]); };
      c.fillStyle = PAPER; win(); c.fill();
      // Sky: long wavering lines, thinning toward the light low down.
      c.save(); win(); c.clip();
      for (let y = 124; y < 236; y += 5.5) {
        c.strokeStyle = GREEN; c.lineWidth = Math.max(.5, 2.6 - (y - 124) / 48);
        c.beginPath();
        for (let x = 36; x <= 284; x += 6) { const yy = y + Math.sin(x * .06 + y) * 1.6 + (random() - .5) * 1.2; if (x === 36) c.moveTo(x, yy); else c.lineTo(x, yy); }
        c.stroke();
      }
      // The hills behind, hatched.
      const hills = () => { c.beginPath(); c.moveTo(36, 262); for (let x = 36; x <= 284; x += 8) c.lineTo(x, 236 - Math.sin(x / 26) * 9 - Math.sin(x / 9) * 3); c.lineTo(284, 262); c.closePath(); };
      c.fillStyle = PAPER; hills(); c.fill();
      hatch(hills, -.5, 4, 1.6, 0, GREEN);
      // Water in front: level lines, broken.
      for (let y = 272; y < 312; y += 5) {
        c.strokeStyle = GREEN; c.lineWidth = 1.8;
        for (let x = 40; x < 280; x += 18 + random() * 16) { c.beginPath(); c.moveTo(x, y + random()); c.lineTo(x + 10 + random() * 16, y + random()); c.stroke(); }
      }
      // The mosque: the hall's tent in four facets, each its own hatching, outlined; the porch's colonnade; the base.
      const base = 266, apex = [160, 150];
      const facet = (pts, angle, gap) => {
        const path = () => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
        c.fillStyle = PAPER; path(); c.fill();
        hatch(path, angle, gap, 1.3, 0, GREEN);
        c.strokeStyle = GREEN; c.lineWidth = 2.2; path(); c.stroke();
      };
      facet([apex, [104, base], [134, base]], 1.1, 3.2);
      facet([apex, [134, base], [178, base]], Math.PI / 2, 4.5);
      facet([apex, [178, base], [222, base]], .35, 3.6);
      facet([[178, 196], [222, base], [246, base], [214, 212]], .2, 3);
      c.fillStyle = GREEN; c.fillRect(96, base, 158, 5);
      for (let x = 140; x < 246; x += 11) { c.fillRect(x, base - 14, 2, 14); }
      c.fillRect(138, base - 16, 110, 3);
      // The finial: a crescent on a short spire.
      c.fillStyle = GREEN; c.fillRect(158.8, 128, 2.4, 22);
      c.beginPath(); c.arc(160, 124, 6, 0, Math.PI * 2); c.fill();
      c.fillStyle = PAPER; c.beginPath(); c.arc(162.5, 122, 5, 0, Math.PI * 2); c.fill();
      // Two pencil minarets, shaded down one side.
      [[78, 92], [242, 122]].forEach(([x, top]) => {
        c.fillStyle = PAPER; c.beginPath(); c.moveTo(x - 6, base); c.lineTo(x - 4, top + 26); c.lineTo(x, top); c.lineTo(x + 4, top + 26); c.lineTo(x + 6, base); c.closePath(); c.fill();
        c.strokeStyle = GREEN; c.lineWidth = 2; c.stroke();
        c.fillStyle = GREEN; c.fillRect(x, top + 26, 4.5, base - top - 26);
        c.fillRect(x - 8, top + 64, 16, 3);
      });
      c.restore();
      c.strokeStyle = PAPER; c.lineWidth = 3; win(); c.stroke();
      // The flourishes in the corners of the window.
      const curl = (x, y, sx, sy) => {
        c.save(); c.translate(x, y); c.scale(sx, sy);
        c.strokeStyle = PAPER; c.lineWidth = 2.2; c.lineCap = 'round';
        c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(14, -2, 20, -14, 12, -22); c.bezierCurveTo(6, -28, -2, -20, 4, -15); c.stroke();
        c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-2, 14, -14, 20, -22, 12); c.bezierCurveTo(-28, 6, -20, -2, -15, 4); c.stroke();
        c.restore();
      };
      curl(54, 300, 1, 1); curl(266, 300, -1, 1); curl(52, 128, 1, -1); curl(268, 128, -1, -1);
      // The name in both scripts.
      c.fillStyle = PAPER;
      c.textAlign = 'center';
      c.font = `700 44px ${font('--font-editorial', 'serif')}`;
      spaced(c, 'PAKISTAN', 160, 74, 44, .06);
      c.textAlign = 'right';
      c.font = `400 26px "Noto Nastaliq Urdu", "Geeza Pro", "Damascus", "Arial", sans-serif`;
      c.fillText('پاکستان', 268, 108);
      // The value panel at the foot: the city and what it is, and the value, ruled off.
      c.strokeStyle = PAPER; c.lineWidth = 2;
      c.beginPath(); c.moveTo(X0 + 6, 322); c.lineTo(X1 - 6, 322); c.moveTo(232, 322); c.lineTo(232, Y1 - 6); c.stroke();
      c.textAlign = 'center';
      c.font = `700 25px ${font('--font-editorial', 'serif')}`;
      spaced(c, 'ISLAMABAD', 132, 358, 25, .05);
      spaced(c, 'POSTAGE', 132, 388, 25, .07);
      // (spaced leaves the alignment at the left: the value is centred in its panel.)
      c.textAlign = 'center';
      c.font = `700 48px ${font('--font-editorial', 'serif')}`;
      c.fillText('50', 264, 372);
      c.font = `400 18px "Noto Nastaliq Urdu", "Geeza Pro", "Damascus", "Arial", sans-serif`;
      c.fillText('پیسے', 264, 396);
    },
    finish(c) {
      // Paper, matte; the ink a little glossy where it lies thick.
      c.fillStyle = 'rgb(0, 30, 0)';
      c.fillRect(0, 0, 320, 430);
      c.fillStyle = 'rgb(0, 90, 0)';
      c.fillRect(22, 22, 276, 386);
    },
  },

  /**
   * Rawalpindi's truck art, where the trucks of the whole country are painted: a panel in its colours, a scalloped
   * border, two blooms, and the city's name in hand-painted yellow outlined in black.
   */
  truck: {
    size: [420, 290],
    art(c) {
      // The panel and its border of scallops in turn.
      c.fillStyle = '#16226b';
      c.beginPath(); c.roundRect(0, 0, 420, 290, 40); c.fill();
      const colours = ['#f4c430', '#e5323b', '#1fa463', '#ff8a1f', '#e94d9b'];
      c.save();
      c.beginPath(); c.roundRect(0, 0, 420, 290, 40); c.clip();
      let k = 0;
      const scallop = (x, y) => { c.fillStyle = colours[k++ % colours.length]; c.beginPath(); c.arc(x, y, 15, 0, Math.PI * 2); c.fill(); };
      for (let x = 15; x <= 420; x += 26) { scallop(x, 0); scallop(x, 290); }
      for (let y = 26; y < 290; y += 26) { scallop(0, y); scallop(420, y); }
      c.restore();
      c.fillStyle = '#b3122d';
      c.beginPath(); c.roundRect(30, 30, 360, 230, 22); c.fill();
      c.strokeStyle = '#f4c430'; c.lineWidth = 5;
      c.beginPath(); c.roundRect(40, 40, 340, 210, 16); c.stroke();
      // The blooms, each side.
      const bloom = (x, y, r, petal, heart) => {
        for (let i = 0; i < 8; i++) {
          const a = i / 8 * Math.PI * 2;
          c.fillStyle = i % 2 ? petal : '#f4c430';
          c.beginPath(); c.ellipse(x + Math.cos(a) * r * .55, y + Math.sin(a) * r * .55, r * .5, r * .26, a, 0, Math.PI * 2); c.fill();
        }
        c.fillStyle = heart; c.beginPath(); c.arc(x, y, r * .3, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#16226b'; c.beginPath(); c.arc(x, y, r * .12, 0, Math.PI * 2); c.fill();
      };
      bloom(88, 145, 46, '#1fa463', '#ff8a1f');
      bloom(332, 145, 46, '#e94d9b', '#1fa463');
      // The name: yellow, outlined, as the painters letter it.
      c.textAlign = 'center';
      c.font = `400 76px ${font('--font-editorial', 'serif')}`;
      c.lineJoin = 'round';
      c.lineWidth = 12; c.strokeStyle = '#111';
      c.strokeText('Pindi', 210, 162);
      c.fillStyle = '#ffd23f';
      c.fillText('Pindi', 210, 162);
      c.font = `800 20px ${font('--font-body', 'sans-serif')}`;
      c.fillStyle = '#fff6e2';
      spaced(c, 'MADE IN', 210, 92, 20, .3);
      spaced(c, 'PAKISTAN', 210, 222, 20, .3);
    },
    finish(c) {
      // The border foil (holographic), the panel gloss.
      c.fillStyle = 'rgb(200, 120, 0)';
      c.fillRect(0, 0, 420, 290);
      c.fillStyle = 'rgb(0, 230, 0)';
      c.fillRect(30, 30, 360, 230);
    },
  },

  /** Chai: a cup of doodh patti on its saucer, steaming. How a day of work starts. */
  chai: {
    size: [300, 300],
    art(c) {
      c.fillStyle = '#f4e3c3';
      c.beginPath(); c.arc(150, 150, 150, 0, Math.PI * 2); c.fill();
      // Steam.
      c.strokeStyle = '#ffffff'; c.lineWidth = 9; c.lineCap = 'round';
      [[118, 0], [150, 1], [182, 0]].forEach(([x, lift]) => {
        c.beginPath(); c.moveTo(x, 118 - lift * 6);
        c.bezierCurveTo(x - 14, 98, x + 14, 82, x, 60 - lift * 6);
        c.stroke();
      });
      // Saucer, cup, handle, the tea's surface.
      c.fillStyle = '#ffffff';
      c.beginPath(); c.ellipse(150, 222, 98, 22, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = INK; c.lineWidth = 6;
      c.beginPath(); c.ellipse(150, 222, 98, 22, 0, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.arc(214, 168, 22, -Math.PI / 2, Math.PI / 2); c.stroke();
      c.fillStyle = '#ffffff';
      c.beginPath(); c.moveTo(86, 132); c.lineTo(214, 132); c.quadraticCurveTo(208, 214, 150, 216); c.quadraticCurveTo(92, 214, 86, 132); c.closePath(); c.fill();
      c.strokeStyle = INK; c.stroke();
      c.fillStyle = '#b07a4a';
      c.beginPath(); c.ellipse(150, 134, 62, 12, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = INK; c.lineWidth = 6;
      c.beginPath(); c.ellipse(150, 134, 64, 13, 0, 0, Math.PI * 2); c.stroke();
      c.fillStyle = WINE;
      c.font = `800 24px ${font('--font-body', 'sans-serif')}`;
      spaced(c, 'CHAI FIRST', 150, 274, 24, .18);
    },
  },

  /** Pakistan's flag, with a little wave in it: the white band at the hoist, the crescent and star on the green. */
  flag: {
    size: [300, 210],
    art(c) {
      c.save();
      // The wave: drawn in thin columns, each moved a little up or down.
      const flat = document.createElement('canvas');
      flat.width = 300; flat.height = 200;
      const f = flat.getContext('2d', CANVAS);
      f.fillStyle = '#ffffff'; f.fillRect(0, 0, 75, 200);
      f.fillStyle = '#01411c'; f.fillRect(75, 0, 225, 200);
      f.fillStyle = '#ffffff';
      f.beginPath(); f.arc(187, 100, 56, 0, Math.PI * 2); f.fill();
      f.fillStyle = '#01411c';
      f.beginPath(); f.arc(206, 86, 50, 0, Math.PI * 2); f.fill();
      star(f, 222, 74, 20, '#ffffff', -.5);
      for (let x = 0; x < 300; x += 4) {
        const dy = Math.sin(x / 300 * Math.PI * 1.6) * 5;
        const shade = .1 * Math.cos(x / 300 * Math.PI * 1.6);
        c.drawImage(flat, x, 0, 4, 200, x, 5 + dy, 4, 200);
        c.fillStyle = shade > 0 ? `rgba(255,255,255,${shade})` : `rgba(0,0,0,${-shade})`;
        c.fillRect(x, 5 + dy, 4, 200);
      }
      c.restore();
    },
  },

  /** A name tag. */
  hello: {
    size: [440, 290],
    art(c) {
      c.fillStyle = '#c73a3f';
      c.beginPath(); c.roundRect(0, 0, 440, 290, 34); c.fill();
      c.fillStyle = '#fffdf8';
      c.beginPath(); c.roundRect(16, 104, 408, 150, 14); c.fill();
      c.fillStyle = '#fffdf8';
      c.font = `800 54px ${font('--font-body', 'sans-serif')}`;
      spaced(c, 'HELLO', 220, 62, 54, .12);
      c.font = `700 26px ${font('--font-body', 'sans-serif')}`;
      spaced(c, 'MY NAME IS', 220, 93, 26, .16);
      c.fillStyle = INK;
      c.textAlign = 'center';
      c.font = `400 104px ${font('--font-editorial', 'serif')}`;
      c.fillText('Saad', 220, 218);
    },
  },

  /** A holographic burst with a line on it. */
  star: {
    size: [360, 360],
    art(c, spec) {
      const points = 14;
      c.beginPath();
      for (let i = 0; i < points * 2; i++) {
        const a = i / (points * 2) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 136 : 180;
        c.lineTo(180 + Math.cos(a) * r, 180 + Math.sin(a) * r);
      }
      c.closePath();
      const g = c.createRadialGradient(150, 130, 20, 180, 180, 190);
      g.addColorStop(0, '#f6efe4'); g.addColorStop(1, '#d8cde6');
      c.fillStyle = g;
      c.fill();
      c.fillStyle = INK;
      c.textAlign = 'center';
      c.font = `400 56px ${font('--font-editorial', 'serif')}`;
      (spec.text ?? []).forEach((line, i, all) => c.fillText(line, 180, 196 + (i - (all.length - 1) / 2) * 60));
    },
    finish(c) {
      c.fillStyle = 'rgb(255, 255, 0)';
      c.fillRect(0, 0, 360, 360);
    },
  },

  /** A tool's mark, on a round white sticker. */
  tool: {
    size: [240, 240],
    art(c, spec) {
      c.fillStyle = '#ffffff';
      c.beginPath(); c.arc(120, 120, 120, 0, Math.PI * 2); c.fill();
      fitted(c, image(TOOLS[spec.tool]), 120, 120, 150);
    },
  },
};

/**
 * A print, made real: on what is already drawn (and only there: source-atop), a fine grain of paper and ink, specks
 * lighter and darker, denser for `amount`, the same every visit (`seed`); and, faintly, the ink a touch uneven across
 * it, as a press lays it. Without it a sticker reads as a picture on a screen, not a thing printed and cut.
 */
function weather(canvas, seed, amount = 1) {
  const c = canvas.getContext('2d', CANVAS), { width: w, height: h } = canvas, random = seeded(seed);
  c.save();
  c.globalCompositeOperation = 'source-atop';
  // Uneven ink: a few broad soft patches, a shade lighter.
  for (let i = 0; i < 5; i++) {
    const x = random() * w, y = random() * h, r = (.25 + random() * .35) * Math.max(w, h);
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255, 250, 240, ${.05 * amount})`); g.addColorStop(1, 'rgba(255, 250, 240, 0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
  }
  // The grain.
  const specks = Math.round(w * h / 38 * amount);
  for (let i = 0; i < specks; i++) {
    const light = random() < .5;
    c.fillStyle = light ? `rgba(255, 255, 255, ${.05 + random() * .07})` : `rgba(40, 25, 20, ${.04 + random() * .06})`;
    c.fillRect(random() * w, random() * h, 1 + random() * 1.2, 1 + random() * 1.2);
  }
  c.restore();
}

/**
 * The white vinyl border round a drawing's shape: its silhouette, spread out `border` px each way. `whole`: round its
 * full rectangle instead (the stamp, whose corners its holes leave as crumbs: spread out, those were specks).
 */
function dieCut(inner, border, colour, whole = false) {
  const out = document.createElement('canvas');
  out.width = inner.width + border * 2;
  out.height = inner.height + border * 2;
  const c = out.getContext('2d', CANVAS);
  const silhouette = document.createElement('canvas');
  silhouette.width = inner.width; silhouette.height = inner.height;
  const s = silhouette.getContext('2d', CANVAS);
  s.drawImage(inner, 0, 0);
  if (!whole) s.globalCompositeOperation = 'source-in';
  s.fillStyle = colour;
  s.fillRect(0, 0, inner.width, inner.height);
  for (let k = 0; k < 32; k++) {
    const a = k / 32 * Math.PI * 2;
    c.drawImage(silhouette, border + Math.cos(a) * border, border + Math.sin(a) * border);
  }
  c.drawImage(silhouette, border, border);
  return out;
}

const GRID = 64;

/**
 * Sticker `spec`'s canvases at their size, still blank, and nothing solid to pick up: what the book is built with
 * while the loader is up. drawSticker fills them in afterwards.
 */
export function blankSticker(spec) {
  const [w, h] = KINDS[spec.kind].size;
  const border = Math.round(Math.max(w, h) * .045);
  const make = () => {
    const canvas = document.createElement('canvas');
    canvas.width = w + border * 2; canvas.height = h + border * 2;
    return canvas;
  };
  const colour = make();
  return { colour, finish: make(), aspect: colour.height / colour.width, solid: () => false };
}

/**
 * Draw sticker `spec` into `into` ({ colour, finish } canvases, made here the
 * first time): returns { colour, finish, aspect, solid(u, v) }.
 */
export function drawSticker(spec, into = {}) {
  const kind = KINDS[spec.kind];
  const [w, h] = kind.size;
  const border = Math.round(Math.max(w, h) * .045);
  const inner = document.createElement('canvas');
  inner.width = w; inner.height = h;
  kind.art(inner.getContext('2d', CANVAS), spec);
  // (Printed, not drawn: weather. The engraved stamp, on paper, more so.)
  const seed = [...spec.kind].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  weather(inner, seed, spec.kind === 'islamabad' ? 1.6 : 1);
  // Colour: the white border, then the drawing on it.
  const colour = into.colour ?? document.createElement('canvas');
  colour.width = w + border * 2; colour.height = h + border * 2;
  const cc = colour.getContext('2d', CANVAS);
  cc.clearRect(0, 0, colour.width, colour.height);
  // The border: white vinyl, not quite flat white, a faint grain of its own.
  const edge = dieCut(inner, border, '#f9f6ef', spec.kind === 'islamabad');
  weather(edge, seed + 7, .6);
  cc.drawImage(edge, 0, 0);
  cc.drawImage(inner, border, border);
  // Finish: the border gloss vinyl; the drawing what it is made of, only where it is drawn.
  const skin = document.createElement('canvas');
  skin.width = w; skin.height = h;
  const sc = skin.getContext('2d', CANVAS);
  if (kind.finish) kind.finish(sc, spec);
  else { sc.fillStyle = 'rgb(0, 255, 0)'; sc.fillRect(0, 0, w, h); }
  sc.globalCompositeOperation = 'destination-in';
  sc.drawImage(inner, 0, 0);
  const finish = into.finish ?? document.createElement('canvas');
  finish.width = colour.width; finish.height = colour.height;
  const fc = finish.getContext('2d', CANVAS);
  fc.fillStyle = 'rgb(0, 200, 0)';
  fc.fillRect(0, 0, finish.width, finish.height);
  fc.drawImage(skin, border, border);
  // Where it is solid, for picking it up.
  const probe = document.createElement('canvas');
  probe.width = probe.height = GRID;
  const pc = probe.getContext('2d', CANVAS);
  pc.drawImage(colour, 0, 0, GRID, GRID);
  const alpha = pc.getImageData(0, 0, GRID, GRID).data;
  const grid = new Uint8Array(GRID * GRID);
  for (let i = 0; i < grid.length; i++) grid[i] = alpha[i * 4 + 3] > 110 ? 1 : 0;
  return {
    colour, finish,
    aspect: colour.height / colour.width,
    // u across (0 left → 1 right), v up (0 bottom → 1 top), as the texture is.
    solid: (u, v) => u >= 0 && u < 1 && v >= 0 && v < 1 && grid[Math.floor((1 - v) * GRID) * GRID + Math.floor(u * GRID)] === 1,
  };
}

/** Everything the stickers draw with, loaded: resolves when it is (or has failed). */
export function stickerImages() {
  const all = [portrait, letters, ring, ...Object.values(TOOLS)].map(src => image(src));
  return Promise.all([document.fonts?.ready, ...all.map(img => img.decode().catch(() => {}))]);
}
