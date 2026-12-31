import {
  AdditiveBlending, CatmullRomCurve3, Color, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, PlaneGeometry, CylinderGeometry,
  DoubleSide, Matrix4, Quaternion, Vector3, Euler,
} from 'three';
import { LITE } from '../../src/lib/device.js';
import coin from '../../src/assets/monogram-ring.svg?raw';
import letters from '../../src/assets/monogram-letters.svg?raw';
import { face } from '../shared/face.js';
import { Studio } from '../shared/Studio.js';
import { levelHat } from '../../src/webgl/hero/HatFlight.js';
import { braid, canvas, cap, glyph, keySwitch, Lead, part, picture, shell, slab, strip } from '../shared/parts.js';
import { AT, clamp, feelAt, LOOP, ring, screenAt, smooth, WORDS, wrap } from './time.js';

/**
 * The greeting: a small screen over four keys, 2 0 2 6, the 6 in the site's straw hat. It is pressed, sulks, sees a
 * lasso coming and jumps, into the noose, and is pulled off the screen; its hat hangs in the air until a 7 has dropped
 * into its place, and comes down on that.
 * `draw(t)` is the picture at a time; `film(t, …)` the same, drawn many times over with the lights and the shutter
 * spread, and averaged: soft shadows and motion blur, for a film.
 */
export const KEY = 1.09, REST = -.14, TURN = new Euler(-.02, .3, .115), BOARD = new Euler(-.5, .06, 0), LAST = 1.5 * KEY;
/** Where the 6 is caught, on the board, and how the hat sits on a key: on its top edge, clear of it, of the next key and of the case. */
export const HAT = { wide: 1.1, at: new Vector3(.027, .446, .688), lean: new Euler(0, -.5, .05) };
const HIGH = new Vector3(.75, 2.72, 3.77);
const UP = new Vector3(0, 1, 0), ONE = new Vector3(1, 1, 1);

export class Gadget extends Studio {
  constructor(el, hat, options) {
    super(el, options);
    this.build();
    this.wear(hat);
    this.finish();
    this.pressed = [-9, -9, -9, -9, -9];   // when each key was last pressed by hand: 2, 0, 2, the 6, and the 7 in its place
    this.resize();
  }

  build() {
    const c = this.colours, metal = (colour, roughness, metalness) => new MeshPhysicalMaterial({ color: colour, roughness, metalness });
    const dark = metal('#0d0a0f', .55, 0), steel = metal('#e9e3e4', .25, .9), graphite = metal('#6d626c', .34, .9), graphiteIn = metal('#4a414b', .4, .88);
    const stone = metal('#f6efec', .34, .78), stoneIn = metal('#d8cdcc', .38, .78);
    const root = this.root = new Group();
    this.scene.add(root);

    // The screen.
    this.top = shell({ w: 5.15, h: 1.98, r: .46, deep: .92, rim: .24, frame: .1, floor: .3 }, graphite, graphiteIn, dark, steel);
    const [sw, sh] = this.top.room;
    this.page = canvas(1536, Math.round(1536 * (sh + .04) / (sw + .04)), () => {});
    this.pageMap = picture(this.page);
    const face = part(this.top, new PlaneGeometry(sw + .04, sh + .04), new MeshBasicMaterial({ map: this.pageMap }), 0, 0, -.16);
    face.castShadow = face.receiveShadow = false;
    const glass = part(this.top, new PlaneGeometry(sw + .04, sh + .04), new MeshPhysicalMaterial({ color: '#000', roughness: .16, transparent: true, opacity: .1, blending: AdditiveBlending, envMapIntensity: 1.2, depthWrite: false }), 0, 0, -.13);
    glass.castShadow = false;

    // The keys.
    this.board = shell({ w: 5.4, h: 2.16, r: .52, deep: 1.08, rim: .34, frame: .075, floor: .62 }, stone, stoneIn, dark, steel);
    const clear = new MeshPhysicalMaterial({ color: '#f6eef0', roughness: .15, transparent: true, opacity: .8, clearcoat: 1 }), rose = new MeshPhysicalMaterial({ color: c.rose, roughness: .32, clearcoat: .6, clearcoatRoughness: .3 });
    const spots = [0, 1, 2, 3].map(i => (i - 1.5) * KEY);
    spots.forEach(x => { const s = keySwitch(dark, clear, rose); s.position.set(x, 0, -.62); this.board.add(s); });
    const two = () => cap(c.plum, c.rose, '2', { glow: .55 });
    this.caps = [two(), cap(c.rose, c.plum, '0'), two(), cap(c.rose, c.plum, '6')];
    this.seven = cap(c.ribbon, c.paper, '7', { glow: .34 });
    this.caps.push(this.seven);
    this.caps.forEach((k, i) => { k.position.x = spots[Math.min(3, i)]; k.userData.i = Math.min(3, i); this.board.add(k); });
    // His mark and name, cut into the lip under the keys. (Its hairlines thickened: at this size they were lost.)
    const name = picture(canvas(1024, 192, (x, w, h) => {
      x.fillStyle = x.strokeStyle = c.plum; x.lineJoin = 'round'; x.textBaseline = 'middle'; x.font = '400 118px "DM Serif Display"';
      const wide = x.measureText('Saad Aziz').width, tall = h * .92, left = (w - wide - tall - 34) / 2;
      x.save(); x.translate(left, h * .04); x.scale(tall / 972, tall / 972);
      for (const [svg, size] of [[coin, 1], [letters, .84]]) {
        x.save(); x.translate(486, 486); x.scale(size, size); x.translate(-486, -486);
        const p = new Path2D(/ d="([^"]+)"/.exec(svg)[1]); x.fill(p, 'evenodd'); x.lineWidth = 10; x.stroke(p);
        x.restore();
      }
      x.restore(); x.lineWidth = 4;
      x.fillText('Saad Aziz', left + tall + 34, h / 2); x.strokeText('Saad Aziz', left + tall + 34, h / 2);
    }));
    const cut = part(this.board, new PlaneGeometry(1.5, .281), new MeshPhysicalMaterial({ map: name, transparent: true, roughness: .6, depthWrite: false }), 0, -.915, .003);
    cut.castShadow = false;

    // The plug, its boot, the leads, the strip.
    part(this.board, slab(.62, .62, .1, .42, null, .05), rose, -3.02, 0, -.36);
    part(this.board, slab(.12, .5, .05, .3, null, .02), steel, -2.7, 0, -.42);
    const weave = braid(c.ink, c.paper);
    this.boot = new Lead(this.scene, rose, .15, 40, 20);
    this.low = new Lead(this.scene, weave, .098, 200, LITE ? 10 : 16);
    this.high = new Lead(this.scene, weave, .098, 200, LITE ? 10 : 16);
    // The lasso: the same lead, its noose closed by a rose ferrule.
    this.lasso = new Lead(this.scene, weave, .085, 300, LITE ? 10 : 16);
    this.knot = part(this.scene, new CylinderGeometry(.135, .135, .34, 32), rose);
    const s = strip(c.wine, c.rose);
    this.strip = part(this.scene, s.geometry, s.material);
    this.strip.frustumCulled = false;
    root.add(this.top, this.board);
  }

  /** The site's straw hat. (Not there: they go without.) */
  wear(model) {
    this.hat = new Group();
    this.hat.matrixAutoUpdate = false;
    this.board.add(this.hat);
    if (model?.geometry) {
      const straw = new Mesh(model.geometry, new MeshPhysicalMaterial({ map: model.map, roughness: .78, side: DoubleSide, envMapIntensity: .9 }));
      straw.quaternion.copy(model.mesh.quaternion); straw.position.copy(model.mesh.position); straw.scale.copy(model.mesh.scale);
      levelHat(straw);
      straw.castShadow = straw.receiveShadow = true;
      this.hat.add(straw);
    }
    const flat = new Quaternion().setFromEuler(TURN).multiply(new Quaternion().setFromEuler(BOARD)).invert();
    this.above = UP.clone().applyQuaternion(flat);
    this.seat = new Matrix4().compose(HAT.at, flat.multiply(new Quaternion().setFromEuler(HAT.lean)), new Vector3().setScalar(HAT.wide));
    // Where it is left in the air, and where it comes down.
    this.left = this.sixAt(AT.yank).multiply(this.seat);
    this.home = new Matrix4().makeTranslation(LAST, 0, REST).multiply(this.seat);
  }

  /** The 6 on the board, from its leap on: up, caught, struggling, pulled away. */
  sixAt(s) {
    const up = clamp((s - AT.pop) / (AT.catch - AT.pop)), e = 1 - (1 - up) ** 2.4, held = Math.max(0, s - AT.catch), pull = Math.max(0, s - AT.yank) / .3;
    const p = new Vector3(LAST, 0, REST).lerp(HIGH, e);
    p.z += .5 * Math.sin(Math.min(1, e * 1.02) * Math.PI) ** .8;
    p.x += 11 * pull * pull - .16 * smooth((s - AT.yank + .16) / .16) * (1 - clamp(pull * 3)); p.y += .5 * pull * pull - .1 * Math.exp(-held * 8) * Math.sin(held * 26);
    const kick = .16 * Math.sin(held * 34) * smooth(held / .1) * (1 - clamp(pull)), turn = new Euler(.35 * Math.sin(up * Math.PI), .3 * Math.sin(up * Math.PI) + kick * .6, -.3 * Math.sin(up * Math.PI) + kick - 1.1 * pull);
    return new Matrix4().compose(p, new Quaternion().setFromEuler(turn), ONE);
  }

  /** The hat at `s`: on the 6, by itself, or on the 7, which it rocks on as it settles. `low`: how far the key under it is pressed. */
  hatAt(s, six, low) {
    const m = this.hat.matrix, free = s - AT.yank, landed = s - AT.hat;
    if (free < 0 || landed >= 0) {
      if (s >= AT.pop && free < 0) { m.multiplyMatrices(six.matrix, this.seat); return; }
      let up = 0;
      m.copy(this.home);
      if (landed >= 0) { const fade = Math.exp(-landed * 5) * smooth((AT.swap - s) / .5); const a = .13 * fade * Math.sin(landed * 21), b = .17 * fade * Math.sin(landed * 17); up += (Math.abs(a) + Math.abs(b)) * HAT.wide * .5; m.multiply(new Matrix4().makeRotationFromEuler(new Euler(a, 0, b))); }
      // (It goes down and comes up with its key.)
      m.premultiply(new Matrix4().makeTranslation(this.above.x * up, this.above.y * up, this.above.z * up - low));
      return;
    }
    const a = new Vector3(), b = new Vector3(), q = new Quaternion(), r = new Quaternion(), size = new Vector3(), whole = AT.hat - AT.yank;
    this.left.decompose(a, q, size); this.home.decompose(b, r, size); b.z -= low;
    const off = 1 - Math.exp(-free * 7), down = clamp((s - AT.hat + .46) / .46), fall = down * down;
    a.x -= .62 * off; a.y += (.22 * off + .05 * Math.sin(free * 7)) * (1 - down);
    a.lerp(b, fall); a.x += (b.x - a.x) * Math.sin(down * Math.PI) * .45;
    q.slerp(r, smooth(free / whole)).multiply(new Quaternion().setFromAxisAngle(UP, Math.PI * 4 * smooth(free / whole) ** .8)).multiply(new Quaternion().setFromEuler(new Euler(0, 0, .3 * Math.sin(free / whole * Math.PI))));
    m.compose(a, q, size);
  }

  /** The lasso: thrown in from the right, open; drawn tight about the 6; and gone with it. */
  rope(s, six) {
    const on = s > AT.throw && s < AT.yank + .5;
    this.lasso.mesh.visible = this.knot.visible = on;
    if (!on) return;
    const come = clamp((s - AT.throw) / (AT.catch - AT.throw - .14)), out = (1 - come) ** 2, tight = smooth((s - AT.catch + .05) / .11), taut = smooth((s - AT.yank + .16) / .16);
    const open = this.board.localToWorld(HIGH.clone()).add(new Vector3(14 * out, .15 + 1.1 * out + .35 * Math.sin(come * Math.PI), .3));
    const tip = new Euler(.42 + .5 * out * Math.sin(s * 14), 0, .16 + .35 * out * Math.cos(s * 14)), v = new Vector3(), w = new Vector3();
    const round = (a, lift) => {
      const c = Math.cos(a), n = Math.sin(a), sq = x => Math.sign(x) * Math.abs(x) ** .62;
      v.set(c * 1.02, lift, n * 1.02).applyEuler(tip).add(open);
      w.set(sq(c) * .56, -.32 + lift * .6, .3 + sq(n) * .42).applyMatrix4(six.matrixWorld);
      return v.lerp(w, tight).clone();
    };
    const points = [];
    for (let i = 0; i <= 20; i++) points.push(round(i / 20 * Math.PI * 2, i / 20 * .15));
    const k = points[20].clone(), loose = 1 - taut;
    for (const d of [.55, 1.3, 2.3, 3.6, 5.2, 7.5, 11, 18]) points.push(new Vector3(k.x + d, k.y + d * .1 + loose * (-.42 * Math.sin(Math.min(1, d / 5.2) * Math.PI) + .16 * Math.sin(d * 1.7 - s * 11) * Math.min(1, d)), k.z - d * .03));
    this.lasso.lay(new CatmullRomCurve3(points, false, 'centripetal'));
    this.knot.position.copy(k).lerp(points[21], .3);
    this.knot.quaternion.setFromUnitVectors(UP, v.subVectors(points[21], k).normalize());
  }

  /** How the gadget hangs at `t`: it breathes, and swings when a key leaves or lands. */
  hang(t) {
    const turn = t / LOOP * Math.PI * 2, kick = ring(t, AT.pop, 9.5, 3.4), hit = ring(t, AT.land, 12, 4.6), tap = ring(t, AT.press, 16, 7) + .8 * ring(t, AT.hat, 15, 7) + .5 * ring(t, AT.swap, 16, 8);
    return {
      x: -.06 * kick, y: .05 * Math.sin(turn) + .1 * kick - .17 * hit - .03 * tap,
      rx: TURN.x + .02 * Math.sin(turn + 1) + .07 * kick - .05 * hit - .012 * tap, ry: TURN.y + .035 * Math.sin(turn) - .1 * kick + .07 * hit + .014 * tap, rz: TURN.z + .012 * Math.cos(turn) + .21 * kick - .1 * hit - .018 * tap,
    };
  }

  /** Everything where it is at `t`. */
  pose(t, now = 0, shown = t) {
    const { root, top, board } = this, h = this.hang(t), late = this.hang(t - .07), s = wrap(t);
    root.position.set(h.x, h.y, 0);
    root.rotation.set(h.rx - this.lean.y * .12, h.ry + this.lean.x * .2, h.rz);
    // The screen hangs from the lead: it follows a moment behind the keys.
    top.position.set(-.1 + (late.x - h.x) * .6, 1.3 + (late.y - h.y) * .8, .05);
    top.rotation.set(-.03 + (late.rx - h.rx) * .9, .05 + (late.ry - h.ry), (late.rz - h.rz) * .8);
    board.position.set(.1, -1.13, .1);
    board.rotation.copy(BOARD);

    const dip = (at, long = .2) => { const d = wrap(t - at); return d < long ? Math.sin(d / long * Math.PI) : 0; };
    const hand = i => .21 * Math.sin(clamp((now - this.pressed[i]) / .24) * Math.PI), told = .19 * (dip(AT.press) + dip(AT.swap));
    this.caps.forEach((k, i) => {
      k.position.set((Math.min(3, i) - 1.5) * KEY, 0, REST - hand(i));
      k.rotation.set(0, 0, 0);
      k.visible = true;
    });
    const six = this.caps[3], seven = this.seven, x = LAST, off = s - AT.pop, down = clamp((s - AT.fall) / (AT.land - AT.fall));
    const over = s >= AT.swap + .09;
    six.visible = s < AT.yank + .5 || over;
    seven.visible = s >= AT.fall && !over;
    if (off < 0 || over) six.position.z -= told;
    else this.sixAt(s).decompose(six.position, six.quaternion, six.scale);
    if (seven.visible) {
      const left = 1 - down * down, land = s - AT.land;
      seven.position.set(x + 1.1 * left, 8.6 * left, REST + 9 * left + (land > 0 ? -.2 * Math.exp(-land * 9) * Math.cos(land * 30) * smooth(1 - land / .5) : 0) - hand(4));
      seven.rotation.set(2.4 * left, -1.7 * left, 1.9 * left);
      seven.position.z -= told;
    }
    six.updateMatrix();
    this.hatAt(s, six, told + hand(seven.visible ? 4 : 3));
    root.updateMatrixWorld(true);
    this.rope(s, six);

    // The leads: held at the gadget, and trailing a little after it.
    const on = (o, a, b, c) => o.localToWorld(new Vector3(a, b, c)), dx = late.rz - TURN.z, dy = late.y, slack = (late.y - h.y) * 1.5;
    const plug = [on(board, -3.3, 0, -.57), on(board, -3.62, -.02, -.57), on(board, -3.86, -.24, -.55), on(board, -3.92, -.62, -.52)];
    this.boot.lay(new CatmullRomCurve3(plug));
    const from = on(board, -3.9, -.52, -.525);
    this.low.lay(new CatmullRomCurve3([from, on(board, -3.9, -.95, -.5), on(root, -3.35 + dx * .3, -2.72, -.1), on(root, -2.1 + dx * .8, -3.22 + slack, -.3), on(root, -.3 + dx, -3.4 + slack * 1.4, -.6), on(root, 1.5 + dx, -2.95 + slack, -1), on(root, 2.75, -1.95, -1.4), on(board, 2.75, 1, -1.7), on(top, 2.1, -.5, -1), on(top, 1.2, 0, -.8)], false, 'centripetal'));
    const up = on(top, -1.75, .8, -.55), sway = .1 * Math.sin(t / LOOP * Math.PI * 2 + 2) + dx * 1.2;
    this.high.lay(new CatmullRomCurve3([on(top, -1.72, .3, -.55), up, up.clone().add(new Vector3(.1, .62, -.05)), up.clone().add(new Vector3(.95, 1.12 + sway * .3, -.15)), new Vector3(.6, 3.12 + sway * .8 + dy, -.5), new Vector3(2.5, 2.86 + sway * .7, -.6), new Vector3(4.6, 2.78 + sway * .2, -.6), new Vector3(8, 3.05, -.6), new Vector3(16, 2.7, -.6)], false, 'centripetal'), 2.1);

    const g = this.strip.geometry.attributes.position, a = on(top, -.25, -.8, -.42), b = on(board, -.4, .85, -.45), wide = on(top, .35, -.8, -.42).sub(a), mid = a.clone().lerp(b, .5).add(new Vector3(0, 0, .5));
    const line = new CatmullRomCurve3([a, mid, b]), p = new Vector3();
    for (let i = 0; i <= 24; i++) { line.getPoint(i / 24, p); g.setXYZ(i * 2, p.x - wide.x, p.y - wide.y, p.z - wide.z); g.setXYZ(i * 2 + 1, p.x + wide.x, p.y + wide.y, p.z + wide.z); }
    g.needsUpdate = true;
    this.strip.geometry.computeVertexNormals();
    const say = screenAt(shown), kind = say.face ?? (say.last.startsWith('sad') ? 'sad' : say.last);
    if (kind === 'smile' || kind === 'sad' || kind === 'oh') say.feel = this.feel(shown, kind, now);
    this.write(say);
  }

  /** The face's feelings, and what it makes of whoever is there: it looks after the pointer, and flinches at a key pressed. */
  feel(t, kind, now) {
    const f = feelAt(t, kind), since = now - Math.max(...this.pressed), start = since < .34 ? Math.sin(Math.sqrt(since / .34) * Math.PI) : 0;
    f.x += this.lean.x * .1; f.y -= this.lean.y * .08;
    f.left *= 1 - .85 * start; f.right *= 1 - .85 * start;
    f.y += .07 * start; f.tall *= 1 - .22 * start; f.lift += .5 * start * (1 - Math.max(0, f.lift));
    // (To a hundredth: a face at rest is not drawn again.)
    for (const name in f) f[name] = Math.round(f[name] * 100) / 100;
    return f;
  }

  /** The screen, written again only when it says something else. */
  write(say) {
    const said = JSON.stringify(say);
    if (said === this.said) return;
    this.said = said;
    const c = this.page.getContext('2d'), W = this.page.width, H = this.page.height, { night, paper, rose } = this.colours;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = say.flash ? rose : night;
    c.fillRect(0, 0, W, H);
    c.fillStyle = c.strokeStyle = say.flash ? night : paper;
    c.lineCap = 'round';
    const mood = (x, y, kind, turned) => face(c, x, y, H * .31, kind, say.feel, { turned, knock: night });
    const at = i => W * (.145 + i * .237), tall = H * .56, place = [at(3), H / 2];
    if (say.face) {
      this.words(c, say, W, H, at, tall);
      c.fillStyle = paper;
      c.save(); c.translate(place[0], 0); c.scale(Math.max(.001, say.turn), 1); c.translate(-place[0], 0);
      if (say.face === '7') glyph(c, '7', at(3), H / 2, tall); else mood(...place, say.face);
      c.restore();
    } else {
      ['2', '0', '2'].forEach((d, i) => glyph(c, d, at(i), H / 2, tall));
      const last = say.last, x = at(3);
      if (last === '|') c.fillRect(at(2) + W * .1, H * .2, W * .008, H * .6);
      else if (last === 'oh') mood(...place, 'oh');
      else if (last.startsWith('sad')) mood(...place, 'sad', last.endsWith('u'));
      else if (last) { c.save(); c.translate(x, H / 2); if (last.endsWith('u')) c.rotate(Math.PI); glyph(c, last[0], 0, 0, tall); c.restore(); }
    }
    // A fine grid of pixels over it.
    c.globalAlpha = .16; c.fillStyle = night;
    for (let y = 0; y < H; y += 5) c.fillRect(0, y, W, 1.6);
    for (let x = 0; x < W; x += 5) c.fillRect(x, 0, 1.6, H);
    c.globalAlpha = 1;
    this.pageMap.needsUpdate = true;
  }

  /** The words: 2 0 2 comes apart into the dots it is made of, and these fly over and are the words. */
  words(c, { dots, wave }, W, H, at, tall) {
    const { paper, rose } = this.colours, size = H * .288, left = W * .065, base = H * .5 + size * .27;
    const digits = c => ['2', '0', '2'].forEach((d, i) => glyph(c, d, at(i), H / 2, tall));
    const text = c => {
      c.font = `400 ${size}px Manrope`; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
      [...WORDS].forEach((l, i) => {
        const hop = wave ? Math.sin(clamp(wave * 2.6 - i / WORDS.length * 1.6) * Math.PI) : 0;
        c.fillStyle = hop > .02 ? `#${new Color(paper).lerp(new Color(rose), hop).getHexString()}` : paper;
        c.fillText(l, left + c.measureText(WORDS.slice(0, i)).width, base - hop * H * .13);
      });
    };
    if (dots >= 1) { text(c); return; }
    if (dots <= 0) { digits(c); return; }
    const STEP = 7;
    this.dots ??= (() => {
      const found = draw => {
        const list = [], page = canvas(W, H, x => { x.fillStyle = '#fff'; draw(x); }), d = page.getContext('2d').getImageData(0, 0, W, H).data;
        for (let x = STEP >> 1; x < W; x += STEP) for (let y = STEP >> 1; y < H; y += STEP) if (d[(y * W + x) * 4 + 3] > 110) list.push([x, y]);
        return list;
      };
      const a = found(digits), b = found(text), n = Math.max(a.length, b.length), luck = i => { const v = Math.sin(i * 127.1) * 43758.5453; return v - Math.floor(v); };
      return Array.from({ length: n }, (_, i) => [...a[Math.floor(i * a.length / n)], ...b[Math.floor(i * b.length / n)], luck(i), luck(i + .37)]);
    })();
    const pale = new Color(paper), warm = new Color(rose), shades = Array.from({ length: 9 }, (_, i) => `#${pale.clone().lerp(warm, i / 8).getHexString()}`);
    for (const [x, y, u, v, p, q] of this.dots) {
      const k = smooth((dots * 1.5 - u / W * .35 - p * .15) / 1), up = Math.sin(k * Math.PI), turn = q * 6.283 + k * 5;
      const r = STEP * (1 + .6 * up * p);
      c.fillStyle = shades[Math.round(up * 8)];
      c.fillRect(x + (u - x) * k + Math.cos(turn) * up * H * .16 - r / 2, y + (v - y) * k + Math.sin(turn) * up * H * .2 - r / 2, r, r);
    }
    // (Its edges made clean again at either end.)
    c.globalAlpha = smooth((dots - .93) / .07); if (c.globalAlpha) text(c);
    c.globalAlpha = smooth((.05 - dots) / .05); if (c.globalAlpha) { c.fillStyle = paper; digits(c); }
    c.globalAlpha = 1;
  }

  /** The number on the last key at `t`: none while the 6 is away and the 7 not down yet. */
  last(t) { const s = wrap(t); return s < AT.pop || s >= AT.swap + .09 ? '6' : s >= AT.land ? '7' : ''; }

  /** A key goes down: 0 to 3; the last is whichever is there, the 6 or the 7. False while neither is. */
  press(i, now) {
    if (i === 3) {
      const there = this.last(now);
      if (!there) return false;
      if (there === '7') i = 4;
    }
    this.pressed[i] = now;
    return true;
  }

  /** Which key is under the pointer, 0 to 3. */
  under(x, y) {
    return this.ray(x, y).intersectObjects(this.caps.filter(k => k.visible))[0]?.object.userData.i;
  }
}
