import {
  AdditiveBlending, CatmullRomCurve3, Color, CustomBlending, DirectionalLight, FloatType, Group, HalfFloatType, LinearFilter, Mesh, MeshBasicMaterial,
  MeshPhysicalMaterial, NoBlending, OneFactor, OrthographicCamera, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Raycaster,
  CylinderGeometry, DoubleSide, Matrix4, Quaternion, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget, BackSide, BoxGeometry, Euler,
} from 'three';
import { LITE, pixelRatio } from '../lib/device.js';
import coin from '../assets/monogram-ring.svg?raw';
import letters from '../assets/monogram-letters.svg?raw';
import { levelHat } from '../webgl/hero/HatFlight.js';
import { braid, canvas, cap, glyph, keySwitch, Lead, part, picture, shell, slab, strip } from './parts.js';
import { AT, clamp, LOOP, ring, screenAt, smooth, WORDS, wrap } from './time.js';

/**
 * The greeting: a small screen over four keys, 2 0 2 6, the 6 in the site's straw hat. It is pressed, sulks, sees a
 * lasso coming and jumps, into the noose, and is pulled off the screen; its hat hangs in the air until a 7 has dropped
 * into its place, and comes down on that.
 * `draw(t)` is the picture at a time; `film(t, …)` the same, drawn many times over with the lights and the shutter
 * spread, and averaged: soft shadows and motion blur, for a film.
 */
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const KEY = 1.09, REST = -.14, TURN = new Euler(-.02, .3, .115), BOARD = new Euler(-.5, .06, 0), LAST = 1.5 * KEY;
/** Where the 6 is caught, on the board, and how the hat sits on a key: on its top edge, clear of it, of the next key and of the case. */
const HIGH = new Vector3(.75, 2.72, 3.77), HAT = { wide: 1.1, at: new Vector3(.027, .446, .688), lean: new Euler(0, -.5, .05) };
const UP = new Vector3(0, 1, 0), ONE = new Vector3(1, 1, 1);

export class Gadget {
  constructor(el, hat) {
    this.el = el;
    const renderer = this.renderer = new WebGLRenderer({ canvas: el, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: import.meta.env.DEV });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    this.colours = { ground: css('--ground'), stone: css('--ground-edge'), rule: css('--rule'), ink: css('--ink'), paper: css('--book-paper'), plum: css('--book-spine'), wine: css('--accent'), rose: '#dba8b9', night: css('--figure-shade'), figure: css('--figure'), ribbon: css('--ribbon') };
    this.scene = new Scene();
    this.camera = new PerspectiveCamera(17, 1, 5, 80);
    this.light();
    this.build();
    this.wear(hat);
    this.finish();
    this.lean = new Vector2();
    this.pressed = [-9, -9, -9, -9];
    this.resize();
  }

  /** A studio: one large soft light over the left shoulder, a strip on the right, a low one, dark between them. */
  light() {
    const room = new Scene(), lamp = (w, h, x, y, z, power, tint = '#fff') => {
      const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(tint).multiplyScalar(power), side: 2 }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
    };
    room.add(new Mesh(new BoxGeometry(40, 40, 40), new MeshBasicMaterial({ color: new Color(this.colours.stone).multiplyScalar(.42), side: BackSide })));
    lamp(13, 9, -7, 11, 9, 5.5);
    lamp(3, 14, 13, 2, 5, 3.6);
    lamp(16, 3, 0, -11, 7, 1.1);
    lamp(4, 10, -14, 0, 0, 2.2);
    // (What the fronts face: brighter above, falling away below, or metal has nothing to show.)
    lamp(13, 7, 5, 6, 16, 2.3); lamp(9, 5, 9, -3, 15, 1.2);
    const pmrem = new PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(room, .025, .1, 100).texture;
    this.scene.environmentIntensity = .8;
    pmrem.dispose();
    const lit = (power, size) => {
      const l = new DirectionalLight('#fff', power), c = l.shadow.camera;
      l.castShadow = true; l.shadow.mapSize.setScalar(size); l.shadow.radius = 4; l.shadow.normalBias = .025; l.shadow.bias = -.0004;
      Object.assign(c, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 40 });
      this.scene.add(l);
      return l;
    };
    this.key = lit(1.9, LITE ? 1024 : 2048);
    this.sky = lit(.75, 1024);
    this.aim();
  }

  /** The lights where they stand, or each moved a little (0..1, 0..1) within its own softness. */
  aim(a = .5, b = .5, c = .5, d = .5) {
    this.key.position.set(-6 + (a - .5) * 5, 10 + (b - .5) * 4, 11 + (a - b) * 2.5);
    if (c === .5 && d === .5) this.sky.position.set(3, 5, 14);
    else { const r = Math.sqrt(c), q = d * Math.PI * 2; this.sky.position.set(Math.cos(q) * r * 13, Math.sin(q) * r * 13 + 2, 3 + 12 * Math.sqrt(1 - c)); }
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

  /** The hat at `s`: on the 6, by itself, or on the 7, which it rocks on as it settles. */
  hatAt(s, six, hand) {
    const m = this.hat.matrix, free = s - AT.yank, landed = s - AT.hat;
    if (free < 0 || landed >= 0) {
      if (s >= AT.pop && free < 0) { m.multiplyMatrices(six.matrix, this.seat); return; }
      // (A key pressed goes down without it: it is left standing, gives a hop, and comes down as the key comes up.)
      const hop = d => d > 0 && d < .34 ? .15 * Math.sin(d / .34 * Math.PI) : 0;
      let up = hop(s - AT.press) + hop(wrap(s - AT.swap)) + hop(hand);
      m.copy(this.home);
      if (landed >= 0) { const fade = Math.exp(-landed * 5) * smooth((AT.swap - s) / .5); const a = .13 * fade * Math.sin(landed * 21), b = .17 * fade * Math.sin(landed * 17); up += (Math.abs(a) + Math.abs(b)) * HAT.wide * .5; m.multiply(new Matrix4().makeRotationFromEuler(new Euler(a, 0, b))); }
      m.premultiply(new Matrix4().makeTranslation(this.above.x * up, this.above.y * up, this.above.z * up));
      return;
    }
    const a = new Vector3(), b = new Vector3(), q = new Quaternion(), r = new Quaternion(), size = new Vector3(), whole = AT.hat - AT.yank;
    this.left.decompose(a, q, size); this.home.decompose(b, r, size);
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

  /** The picture is gathered in linear light, then toned and laid on the page's own ground. */
  finish() {
    const quad = m => { const s = new Scene(); s.add(new Mesh(new PlaneGeometry(2, 2), m)); return s; };
    this.flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const vertexShader = 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }';
    this.adding = new ShaderMaterial({ uniforms: { map: { value: null }, share: { value: 1 } }, vertexShader, fragmentShader: 'uniform sampler2D map; uniform float share; varying vec2 at; void main() { gl_FragColor = min(texture2D(map, at), vec4(12.)) * share; }', depthTest: false, depthWrite: false, transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor });
    this.toning = new ShaderMaterial({
      uniforms: { map: { value: null }, ground: { value: new Color(this.colours.ground) }, low: { value: new Color(this.colours.stone) }, shape: { value: new Vector2(1, 1) } },
      vertexShader, depthTest: false, depthWrite: false, blending: NoBlending,
      fragmentShader: `uniform sampler2D map; uniform vec3 ground, low; uniform vec2 shape; varying vec2 at;
        vec3 tone(vec3 c) { float top = max(c.r, max(c.g, c.b)), start = .72; if (top < start) return c; float d = 1. - start, now = 1. - d * d / (top + d - start); c *= now / top; return mix(c, vec3(now), 1. - 1. / (.15 * (top - now) + 1.)); }
        void main() {
          vec4 c = texture2D(map, at);
          float far = length((at - vec2(.45, .56)) * shape);
          vec3 wall = mix(ground, low, smoothstep(.25, 1.15, far) * .75);
          gl_FragColor = vec4(tone(c.rgb) + wall * (1. - clamp(c.a, 0., 1.)), 1.);
          #include <colorspace_fragment>
          gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.;
        }`,
    });
    this.addScene = quad(this.adding);
    this.toneScene = quad(this.toning);
    this.renderer.setClearColor(0, 0);
  }

  resize(w = innerWidth, h = innerHeight, ratio = pixelRatio()) {
    const { renderer, camera } = this;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // As wide as the screen allows, and never taller than leaves room around it.
    // (Clear of the frame's words: beside it on a wide screen, under it on any other.)
    const { aspect } = camera, square = aspect > .62 && aspect < 1.5, wide = 7.75, tall = square ? 12.2 : 9.3, half = Math.tan(camera.fov / 2 * Math.PI / 180);
    this.far = Math.max(wide / aspect, tall) / 2 / half;
    camera.position.set(-.38, square ? -.4 : aspect < 1 ? -.55 : .5, this.far);
    camera.near = this.far - 12; camera.far = this.far + 14;
    camera.updateProjectionMatrix();
    const W = Math.round(w * ratio), H = Math.round(h * ratio);
    this.shot?.dispose(); this.sum?.dispose();
    this.shot = new WebGLRenderTarget(W, H, { type: HalfFloatType, samples: 4 });
    this.sum = new WebGLRenderTarget(W, H, { type: FloatType, depthBuffer: false, minFilter: LinearFilter });
    this.toning.uniforms.shape.value.set(w / Math.max(w, h), h / Math.max(w, h));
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
    this.caps.forEach((k, i) => {
      const hand = clamp((now - this.pressed[Math.min(3, i)]) / .22);
      k.position.set((Math.min(3, i) - 1.5) * KEY, 0, REST - .21 * Math.sin(hand * Math.PI));
      k.rotation.set(0, 0, 0);
      k.visible = true;
    });
    const six = this.caps[3], seven = this.seven, x = LAST, off = s - AT.pop, down = clamp((s - AT.fall) / (AT.land - AT.fall));
    const over = s >= AT.swap + .09;
    six.visible = s < AT.yank + .5 || over;
    seven.visible = s >= AT.fall && !over;
    if (off < 0 || over) six.position.z -= .19 * (dip(AT.press) + dip(AT.swap));
    else this.sixAt(s).decompose(six.position, six.quaternion, six.scale);
    if (seven.visible) {
      const left = 1 - down * down, land = s - AT.land;
      seven.position.set(x + 1.1 * left, 8.6 * left, REST + 9 * left + (land > 0 ? -.2 * Math.exp(-land * 9) * Math.cos(land * 30) * smooth(1 - land / .5) : 0));
      seven.rotation.set(2.4 * left, -1.7 * left, 1.9 * left);
      seven.position.z -= .19 * dip(AT.swap);
    }
    six.updateMatrix();
    this.hatAt(s, six, now - this.pressed[3]);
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
    this.write(screenAt(shown));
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
    const mood = (x, y, r, kind, turned) => {
      c.save(); c.translate(x, y); if (turned) c.rotate(Math.PI);
      c.lineWidth = r * .085; c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke();
      c.beginPath(); c.ellipse(-r * .3, -r * .22, r * .075, r * .14, 0, 0, 7); c.fill();
      c.beginPath();
      if (kind === 'oh') { c.beginPath(); c.arc(-r * .3, -r * .2, r * .15, 0, 7); c.arc(r * .3, -r * .2, r * .15, 0, 7); c.fill(); c.beginPath(); c.ellipse(0, r * .38, r * .15, r * .2, 0, 0, 7); c.stroke(); c.restore(); return; }
      if (kind === 'wink') { c.moveTo(r * .17, -r * .2); c.lineTo(r * .43, -r * .2); c.stroke(); } else { c.ellipse(r * .3, -r * .22, r * .075, r * .14, 0, 0, 7); c.fill(); }
      c.beginPath(); if (kind === 'sad') c.arc(0, r * .68, r * .42, Math.PI * 1.2, Math.PI * 1.8); else c.arc(0, r * .05, r * .5, Math.PI * .16, Math.PI * .84);
      c.stroke(); c.restore();
    };
    const at = i => W * (.145 + i * .237), tall = H * .56, face = [at(3), H / 2, H * .27];
    if (say.face) {
      this.words(c, say, W, H, at, tall);
      c.fillStyle = paper;
      c.save(); c.translate(face[0], 0); c.scale(Math.max(.001, say.turn), 1); c.translate(-face[0], 0);
      if (say.face === '7') glyph(c, '7', at(3), H / 2, tall); else mood(...face, say.face);
      c.restore();
    } else {
      ['2', '0', '2'].forEach((d, i) => glyph(c, d, at(i), H / 2, tall));
      const last = say.last, x = at(3);
      if (last === '|') c.fillRect(at(2) + W * .1, H * .2, W * .008, H * .6);
      else if (last === 'oh') mood(...face, 'oh');
      else if (last.startsWith('sad')) mood(...face, 'sad', last.endsWith('u'));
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

  draw(t, now) {
    const { renderer } = this;
    this.pose(t, now);
    renderer.setRenderTarget(this.shot);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(null);
    this.toning.uniforms.map.value = this.shot.texture;
    renderer.render(this.toneScene, this.flat);
  }

  film(t, shutter = 1 / 60, times = 32) {
    const { renderer, camera } = this, size = renderer.getDrawingBufferSize(new Vector2());
    const spread = (i, base) => { let f = 1, r = 0; for (i += 1; i > 0; i = Math.floor(i / base)) { f /= base; r += f * (i % base); } return r; };
    renderer.setRenderTarget(this.sum);
    renderer.clear();
    renderer.autoClear = false;
    this.adding.uniforms.share.value = 1 / times;
    for (let i = 0; i < times; i++) {
      this.pose(t + (i / times - .5) * shutter, 0, t);
      this.aim(spread(i, 2), spread(i, 3), spread(i, 5), spread(i, 7));
      camera.setViewOffset(size.x, size.y, spread(i, 3) - .5, spread(i, 2) - .5, size.x, size.y);
      renderer.setRenderTarget(this.shot);
      renderer.clear();
      renderer.render(this.scene, camera);
      this.adding.uniforms.map.value = this.shot.texture;
      renderer.setRenderTarget(this.sum);
      renderer.render(this.addScene, this.flat);
    }
    camera.clearViewOffset();
    renderer.autoClear = true;
    renderer.setRenderTarget(null);
    this.toning.uniforms.map.value = this.sum.texture;
    renderer.render(this.toneScene, this.flat);
  }

  /** A key goes down: 0 to 3. */
  press(i, now) { this.pressed[i] = now; }

  /** Which key is under the pointer, 0 to 3. */
  under(x, y) {
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), this.camera);
    return ray.intersectObjects(this.caps.filter(k => k.visible))[0]?.object.userData.i;
  }
}
