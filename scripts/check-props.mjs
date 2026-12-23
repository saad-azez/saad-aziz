import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as THREE from 'three';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { WORDMARK } from '../src/webgl/hero/wordmark.paths.js';
import HatFlight, { HAT_SEATS, HAT_SIZE, levelHat } from '../src/webgl/hero/HatFlight.js';

// Decode the actual supplied models without requiring a browser image decoder.
async function model(path) {
  const bytes = await fs.readFile(path), length = bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.subarray(20, 20 + length)), bin = 28 + length;
  const root = new THREE.Group(), map = new THREE.Texture();
  for (const node of json.nodes) {
    if (node.mesh === undefined) continue;
    const primitive = json.meshes[node.mesh].primitives[0], geometry = new THREE.BufferGeometry();
    for (const [name, index] of Object.entries(primitive.attributes)) {
      const a = json.accessors[index], v = json.bufferViews[a.bufferView], size = { VEC3: 3, VEC2: 2 }[a.type];
      const array = new Float32Array(a.count * size);
      for (let i = 0; i < array.length; i++) array[i] = bytes.readFloatLE(bin + (v.byteOffset ?? 0) + (a.byteOffset ?? 0) + i * 4);
      geometry.setAttribute({ POSITION: 'position', NORMAL: 'normal', TEXCOORD_0: 'uv' }[name], new THREE.BufferAttribute(array, size));
    }
    const a = json.accessors[primitive.indices], v = json.bufferViews[a.bufferView], indices = [];
    for (let i = 0; i < a.count; i++) indices.push(bytes.readUInt16LE(bin + (v.byteOffset ?? 0) + (a.byteOffset ?? 0) + i * 2));
    geometry.setIndex(indices);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map }));
    if (node.translation) mesh.position.fromArray(node.translation);
    mesh.name = node.name; root.add(mesh);
  }
  return { scene: root };
}
const font = new FontLoader().parse(JSON.parse(await fs.readFile('src/webgl/hero/saadi.typeface.json')));
const word = new THREE.Group(), bodies = [], letters = [];
let cursor = 0;
for (const letter of WORDMARK.letters) {
  const geometry = new THREE.ExtrudeGeometry(font.generateShapes(letter.fontChar, WORDMARK.fontSize), {
    depth: 5, bevelEnabled: true, bevelThickness: .45, bevelSize: .06, bevelSegments: 3, curveSegments: 36,
  });
  geometry.translate(0, 0, -2.5); geometry.computeBoundingBox();
  const centre = geometry.boundingBox.getCenter(new THREE.Vector3());
  geometry.translate(-centre.x, -centre.y, -centre.z); geometry.computeBoundingBox();
  const body = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial()), glyph = new THREE.Group();
  glyph.add(body); glyph.userData.centre = centre;
  glyph.position.set(cursor - geometry.boundingBox.min.x, centre.y, 0);
  cursor += geometry.boundingBox.max.x - geometry.boundingBox.min.x + WORDMARK.capHeight * .018;
  word.add(glyph); letters.push(glyph); bodies.push(body);
}
// (About the word's middle, as on the page.)
const centre = letters[1].position.y;
letters.forEach(letter => { letter.position.y -= centre; letter.userData.stood = letter.position.clone(); });
const owner = { word, font, letters, bodies, capHeight: 70 };
const hatModel = await model('src/assets/3D/straw_hat.glb'), hatMesh = hatModel.scene.children[0];
levelHat(hatMesh);
const hat = new THREE.Group(); hat.add(hatMesh); hat.scale.setScalar((bodies[0].geometry.boundingBox.max.x - bodies[0].geometry.boundingBox.min.x) * HAT_SIZE);
const flight = new HatFlight({ owner, hat, hatMesh, addHatShade() {}, setHatShade() {} }); flight.prepare();
// Worn, any way it may come down: seen from the front, and from as far round as the parallax turns it, the letter's top
// is behind the hat (which is drawn in front of them all: Props HAT_VERTEX), and no more than its top: it is to be read.
assert.match(await fs.readFile('src/webgl/hero/Props.js', 'utf8'), /gl_Position\.z \+= projectionMatrix\[2\]\[2\]/);
const ray = new THREE.Raycaster(), corner = new THREE.Vector3();
hatMesh.material.side = THREE.DoubleSide;
let deepest = 0;
HAT_SEATS.forEach((seat, i) => seat.ways.forEach((way, n) => {
  if (process.argv[2] && +process.argv[2] !== i) return;
  flight.rest(flight.seat(i, way), 0);
  hat.position.sub(letters[i].position).add(letters[0].position); hat.updateMatrixWorld(true);
  const position = bodies[i].geometry.getAttribute('position'), top = bodies[i].geometry.boundingBox.max.y;
  // Held up by it: the letter's top is up inside the crown, over the plane of the brim, at its middle.
  const inside = hat.worldToLocal(new THREE.Vector3(seat.contact[0], top, 0).applyMatrix4(letters[i].matrixWorld)), up = inside.y * hat.scale.y;
  assert.ok(up > 1.5 && up < .3 * hat.scale.y && Math.hypot(inside.x, inside.z) < .15, `Letter ${i} does not hold the hat, worn ${way}: ${up.toFixed(1)} up inside it`);
  // (Every way from the four corners of the parallax; the first, from in front too, and more closely.)
  for (const [turn, nod] of [...(n ? [] : [[0, 0]]), [.07, 0], [-.07, 0], [0, .05], [0, -.05]]) {
    const toEye = new THREE.Vector3(Math.sin(turn), Math.sin(nod), 1).normalize();
    let covered = 0, deep = 0;
    for (let v = 0; v < position.count; v += n ? 29 : 5) {
      corner.fromBufferAttribute(position, v);
      const down = top - corner.y;
      if (down > 1.5 && down < 5) continue;
      ray.set(corner.addScaledVector(toEye, -200), toEye);
      if (down >= 5) { if (ray.intersectObject(hatMesh, false).length) deep = Math.max(deep, down); continue; }
      assert.ok(ray.intersectObject(hatMesh, false).length, `Letter ${i} shows through the hat, worn ${way}, at ${corner.toArray().map(v => v.toFixed(1))}, turned ${turn}, ${nod}`);
      covered++;
    }
    assert.ok(covered > 3, `${covered}`);
    deepest = Math.max(deepest, deep);
    assert.ok(deep < 14, `Letter ${i} is hidden ${deep.toFixed(1)} of 70 down by the hat, worn ${way}`);
  }
}));
// To the next letter down the wind: straight up out of the one, over the tops of the rest, and straight down.
flight.reset();
let seed = 7; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647, ways = new Set();
const brim = hatMesh.geometry.getAttribute('position');
assert.equal(flight.plan(-1, { random }), null, 'Nowhere to go that way');
for (let n = 0; n < 60; n++) {
  // (And on a short screen, with little room over the word.)
  const room = n % 3 ? 81 : 62, dx = flight.current === 0 ? 1 : flight.current === 3 ? -1 : random() < .5 ? 1 : -1;
  const plan = flight.plan(dx, { room, random });
  assert.ok((plan.to - flight.current) * dx > 0, 'Never against the wind');
  assert.ok(Math.abs(plan.turn) < Math.PI * 2.5);
  flight.launch(plan);
  const was = hat.position.clone(), wasTurn = hat.quaternion.clone(), v = new THREE.Vector3(), wasV = new THREE.Vector3();
  let quickest = 0, jolt = 0, turned = 0, frame = 0, hit = 0; const falling = [];
  while (flight.flight) {
    flight.step(1 / 60);
    v.copy(hat.position).sub(was); quickest = Math.max(quickest, Math.hypot(v.x, v.y));
    // (All but as it lands, and bounces.)
    const landing = plan.time - .45 - plan.air, jolted = Math.hypot(v.x - wasV.x, v.y - wasV.y);
    if (landing > -.02 && landing < .36) hit = Math.max(hit, jolted); else jolt = Math.max(jolt, jolted);
    if (landing > -plan.fall + .03 && landing < -.02) falling.push(v.y);
    turned = Math.max(turned, hat.quaternion.angleTo(wasTurn));
    was.copy(hat.position); wasTurn.copy(hat.quaternion); wasV.copy(v);
    if (!flight.flight || frame++ % 3) continue;
    hat.updateMatrixWorld(true);
    let low = Infinity, high = -Infinity;
    for (let k = 0; k < brim.count; k += 7) { corner.fromBufferAttribute(brim, k).applyMatrix4(hatMesh.matrixWorld); low = Math.min(low, corner.y); high = Math.max(high, corner.y); }
    const top = 35.6, aside = Math.min(Math.abs(hat.position.x - plan.source.position.x), Math.abs(hat.position.x - plan.target.position.x));
    assert.ok(high < room + 2, `Into the header: ${high.toFixed(1)} of ${room}`);
    if (aside > 8) assert.ok(room < 81 || low > top - 3, `Across a letter: ${aside.toFixed(1)} from its seat, its brim at ${low.toFixed(1)}`);
  }
  assert.ok(falling.length > 8 && falling.every((y, k) => !k || y < falling[k - 1]) && hit > .8 && hit < 2.6, `It falls, faster and faster, and lands: ${[falling.map(y => y.toFixed(2)), hit]}`);
  assert.ok(quickest < 4.6 && jolt < .75 && turned < .16, `Smoothly: ${[quickest, jolt, turned]}`);
  assert.equal(flight.current, plan.to);
  const spot = flight.spots[plan.to];
  assert.ok(hat.position.distanceTo(spot.position) < 1e-6 && hat.quaternion.angleTo(spot.quaternion) < 1e-6);
  ways.add(`${plan.to}|${spot.way}`);
}
assert.ok(ways.size >= 12, `Down many ways: ${ways.size}`);
flight.reset(); assert.equal(flight.current, 0); assert.equal(flight.flight, null);
console.log(`Props: worn by four letters ${HAT_SEATS.reduce((sum, seat) => sum + seat.ways.length, 0)} ways, no more than ${deepest.toFixed(1)} of 70 hidden, flights clear over the letters and reset passed.`);
