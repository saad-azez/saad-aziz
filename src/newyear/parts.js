import {
  BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, ExtrudeGeometry, Group, Mesh,
  MeshPhysicalMaterial, Path, PlaneGeometry, RepeatWrapping, Shape, SRGBColorSpace, TubeGeometry, Vector3,
} from 'three';

/** The gadget's parts: its two cases, its keys, its leads. All built here, no model files. */

const outline = (Kind, w, h, r) => {
  const s = new Kind(), x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0);
  s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2);
  s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI);
  s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
  return s;
};

export const part = (group, geometry, material, x = 0, y = 0, z = 0) => {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
};

/** A slab with softened edges from z = -deep to 0, a window through it if asked. */
export function slab(w, h, r, deep, window, soft = .035) {
  const shape = outline(Shape, w, h, r);
  if (window) shape.holes.push(outline(Path, ...window));
  return new ExtrudeGeometry(shape, { depth: deep - soft * 2, bevelThickness: soft, bevelSize: soft, bevelOffset: -soft, bevelSegments: 4, curveSegments: 20 }).translate(0, 0, soft - deep);
}

/** A case: two shells with a seam between them, a frame let into the front, four screws, black inside. */
export function shell({ w, h, r, deep, rim, frame, floor }, metal, inner, dark, steel) {
  const g = new Group(), iw = w - rim * 2, ih = h - rim * 2, ir = r - rim * .45;
  const ww = iw - frame * 2, wh = ih - frame * 2, wr = Math.max(.08, ir - frame * .7);
  part(g, slab(w, h, r, deep * .42, [iw, ih, ir]), metal);
  part(g, slab(w, h, r, deep * .565, [iw, ih, ir]), metal, 0, 0, -deep * .435);
  part(g, slab(w - .06, h - .06, r - .03, deep * .1, [iw, ih, ir]), dark, 0, 0, -deep * .38);
  part(g, slab(iw - .035, ih - .035, ir - .017, .4, [ww, wh, wr], .025), inner, 0, 0, -.012);
  part(g, slab(iw, ih, ir, .1), dark, 0, 0, -floor);
  for (const x of [-1, 1]) for (const y of [-1, 1]) {
    const k = r * .62, sx = x * (w / 2 - k), sy = y * (h / 2 - k);
    part(g, new CylinderGeometry(.082, .082, .05, 32).rotateX(Math.PI / 2), dark, sx, sy, -.018);
    part(g, new CylinderGeometry(.058, .07, .07, 32).rotateX(Math.PI / 2), steel, sx, sy, .002);
    part(g, new CylinderGeometry(.031, .031, .012, 6).rotateX(Math.PI / 2), dark, sx, sy, .034);
  }
  return Object.assign(g, { room: [ww, wh] });
}

export const canvas = (w, h, draw) => {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  draw(c.getContext('2d'), w, h);
  return c;
};
export const picture = c => Object.assign(new CanvasTexture(c), { colorSpace: SRGBColorSpace, anisotropy: 8 });

/** A keycap: a square with round corners, drawn in as it rises, its top dished for a finger. */
const LEVELS = [[.505, .09, 0], [.508, .1, .025], [.5, .115, .07], [.484, .13, .2], [.462, .145, .36], [.44, .16, .5], [.42, .165, .6], [.404, .165, .652], [.38, .16, .683], [.348, .15, .69], [.28, .12, .676], [.18, .09, .662], [.09, .045, .654], [.001, .0005, .652]];
export const CAP = .69;
let capShape;
function capGeometry() {
  if (capShape) return capShape;
  const corner = 14, round = corner * 4 + 4, pos = [], uv = [], shade = [], index = [];
  for (const [half, r, z] of LEVELS) {
    const lean = .05 * (z / CAP);     // (Its top sits a little back, as a real key's does.)
    for (let q = 0; q < 4; q++) for (let i = 0; i <= corner; i++) {
      const a = (q + i / corner) * Math.PI / 2, cx = [1, -1, -1, 1][q] * (half - r), cy = [1, 1, -1, -1][q] * (half - r);
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      pos.push(x, y + lean, z); uv.push(x + .5, y + .5);
      const s = .42 + .58 * Math.min(1, z / .6);
      shade.push(s, s, s);
    }
  }
  for (let l = 0; l < LEVELS.length - 1; l++) for (let i = 0; i < round; i++) {
    const a = l * round + i, b = l * round + (i + 1) % round;
    index.push(a, b, b + round, a, b + round, a + round);
  }
  capShape = new BufferGeometry().setIndex(index);
  capShape.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  capShape.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  capShape.setAttribute('color', new BufferAttribute(new Float32Array(shade), 3));
  capShape.computeVertexNormals();
  return capShape;
}

/** Cast resin: lit through at its thin edges, the stem's ring and ribs showing faintly under the top. */
export function cap(colour, ink, digit, { glow = .3 } = {}) {
  const base = new Color(colour), light = `#${base.clone().lerp(new Color('#fff'), .2).getHexString()}`, deep = `#${base.clone().multiplyScalar(.62).getHexString()}`;
  const map = picture(canvas(512, 512, (c, S) => {
    c.fillStyle = colour; c.fillRect(0, 0, S, S);
    const g = c.createRadialGradient(S * .45, S * .4, 0, S * .5, S * .5, S * .46);
    g.addColorStop(0, light); g.addColorStop(1, colour);
    c.fillStyle = g; c.fillRect(0, 0, S, S);
    c.filter = 'blur(3px)'; c.strokeStyle = deep; c.globalAlpha = .34;
    c.lineWidth = 15; c.beginPath(); c.arc(S / 2, S / 2, S * .15, 0, 7); c.stroke();
    c.lineWidth = 11; c.beginPath();
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(S / 2 + x * S * .16, S / 2 + y * S * .16); c.lineTo(S / 2 + x * S * .36, S / 2 + y * S * .36); }
    c.stroke();
    c.filter = 'none'; c.globalAlpha = 1; c.fillStyle = ink; c.textAlign = 'center';
    glyph(c, digit, S / 2, S / 2, S * .42);
  }));
  const material = new MeshPhysicalMaterial({ map, vertexColors: true, roughness: .3, clearcoat: .8, clearcoatRoughness: .16, envMapIntensity: 1 });
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float thin = pow(1. - abs(dot(normalize(vNormal), normalize(vViewPosition))), 1.6);
      totalEmissiveRadiance += diffuseColor.rgb * (${(glow * .35).toFixed(3)} + thin * ${glow.toFixed(3)});`);
  };
  const mesh = new Mesh(capGeometry(), material);
  mesh.castShadow = mesh.receiveShadow = true;
  // (Hollow, as they are: its inside, seen as it turns over.)
  mesh.add(new Mesh(capGeometry(), new MeshPhysicalMaterial({ color: deep, roughness: .5, side: BackSide })));
  return mesh;
}

/** A digit in the middle of (x, y), `size` tall: the light sans, a dot in its nought. */
export function glyph(c, digit, x, y, size) {
  c.font = `300 ${size * 1.36}px Manrope`;
  c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  const m = c.measureText(digit);
  c.fillText(digit, x, y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  if (digit === '0') { const d = size * .13; c.fillRect(x - d / 2, y - d / 2, d, d); }
}

/** The switch under a key. */
export function keySwitch(dark, clear, stem) {
  const g = new Group();
  part(g, slab(.8, .8, .06, .22, null, .03), dark, 0, 0, .2);
  part(g, slab(.62, .62, .06, .16, null, .04), dark, 0, 0, .33);
  part(g, slab(.46, .46, .07, .08, null, .03), clear, 0, 0, .38);
  part(g, new CylinderGeometry(.15, .15, .06, 32).rotateX(Math.PI / 2), clear, 0, 0, .4);
  part(g, new BoxGeometry(.24, .07, .2), stem, 0, 0, .47);
  part(g, new BoxGeometry(.07, .24, .2), stem, 0, 0, .47);
  return g;
}

/** A woven lead: dark, with runs of light thread. */
export function braid(dark, light) {
  const across = 10, along = 60, C = 26;
  const draw = flat => canvas(across * C, along * C, (c, w, h) => {
    c.fillStyle = flat ? '#000' : dark; c.fillRect(0, 0, w, h);
    for (let j = -1; j <= along; j++) for (let i = -1; i <= across; i++) {
      const run = Math.floor((j + 60) / 10), lit = (((i + 10) % across) + run * 3) % across < 5 && run % 2 === 0;
      const left = (i + j) & 1;
      c.save();
      c.translate((i + .5) * C, (j + .5) * C); c.rotate(left ? .75 : -.75);
      const g = c.createLinearGradient(0, -C * .4, 0, C * .4);
      if (flat) { g.addColorStop(0, '#333'); g.addColorStop(.5, '#fff'); g.addColorStop(1, '#333'); }
      else { const base = new Color(lit ? light : dark), hi = lit ? base : base.clone().lerp(new Color(light), .14); g.addColorStop(0, `#${base.clone().multiplyScalar(.55).getHexString()}`); g.addColorStop(.5, `#${hi.getHexString()}`); g.addColorStop(1, `#${base.clone().multiplyScalar(.55).getHexString()}`); }
      c.fillStyle = g;
      c.beginPath(); c.ellipse(0, 0, C * .74, C * .36, 0, 0, 7); c.fill();
      c.restore();
    }
  });
  const map = picture(draw(false)), bumpMap = new CanvasTexture(draw(true));
  for (const t of [map, bumpMap]) t.wrapS = t.wrapT = RepeatWrapping;
  return new MeshPhysicalMaterial({ map, bumpMap, bumpScale: 2.2, roughness: .7 });
}

/** A lead along a curve that moves: its rings are laid again for each picture. */
export class Lead {
  constructor(group, material, thick, rings = 180, sides = 16) {
    Object.assign(this, { thick, rings, sides });
    this.mesh = part(group, new TubeGeometry(undefined, rings, thick, sides), material);
    this.mesh.frustumCulled = false;
    this.p = Array.from({ length: rings + 1 }, () => new Vector3());
  }

  lay(curve, tile = 2.1) {
    const { p, rings, sides, thick } = this, g = this.mesh.geometry, pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i <= rings; i++) curve.getPoint(i / rings, p[i]);
    const along = new Vector3(), n = new Vector3(0, 0, 1), b = new Vector3();
    let gone = 0;
    for (let i = 0; i <= rings; i++) {
      along.subVectors(p[Math.min(rings, i + 1)], p[Math.max(0, i - 1)]).normalize();
      n.addScaledVector(along, -n.dot(along)).normalize();
      b.crossVectors(along, n);
      if (i) gone += p[i].distanceTo(p[i - 1]);
      for (let j = 0; j <= sides; j++) {
        const a = -j / sides * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = i * (sides + 1) + j;
        const x = n.x * c + b.x * s, y = n.y * c + b.y * s, z = n.z * c + b.z * s;
        nor.setXYZ(k, x, y, z);
        pos.setXYZ(k, p[i].x + x * thick, p[i].y + y * thick, p[i].z + z * thick);
        uv.setXY(k, j / sides, gone / tile);
      }
    }
    pos.needsUpdate = nor.needsUpdate = uv.needsUpdate = true;
  }
}

/** The flat strip between the two cases, its tracks printed on it. */
export function strip(base, track) {
  const map = picture(canvas(512, 256, (c, w, h) => {
    c.fillStyle = base; c.fillRect(0, 0, w, h);
    c.strokeStyle = track; c.lineWidth = 7;
    for (let i = 0; i < 17; i++) { const x = 26 + i * 28.8, d = i > 4 && i < 12 ? 24 : 0; c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h * .3); c.lineTo(x + d, h * .62); c.lineTo(x + d, h); c.stroke(); }
  }));
  return { geometry: new PlaneGeometry(1, 1, 1, 24), material: new MeshPhysicalMaterial({ map, roughness: .35, clearcoat: .6, side: 2 }) };
}
