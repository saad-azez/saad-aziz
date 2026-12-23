import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import * as THREE from 'three';
import Breeze, { BREEZE } from '../src/webgl/hero/breeze.js';
import HatFlight from '../src/webgl/hero/HatFlight.js';
import { HAT } from '../src/webgl/hero/hatColours.js';

// The same every time (or as `node check-wind.mjs 5` has it).
let seed = Number(process.argv[2] ?? 1) * 7919;
Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;

// The weather: it gets up slowly, never stops but to come round, and never jumps.
{
  const breeze = new Breeze(() => .4); let was = 0, still = 0, most = 0, ways = new Set();
  for (let t = 0; t < 120; t += 1 / 60) {
    breeze.step(1 / 60); const at = breeze.at(40);
    assert.ok(Math.abs(at - was) < .03, 'No gusts'); was = at; most = Math.max(most, Math.abs(at));
    if (t > 5 && Math.abs(breeze.flow) < .3) still++;
    if (Math.abs(breeze.flow) > .9) ways.add(Math.sign(breeze.flow));
  }
  assert.ok(most > .8 && most <= 1 && still / 60 < 10 && ways.size === 2, `${[most, still / 60, ways.size]}`);
}

const tickers = new Set(), heard = new Map();
const listen = { addEventListener: (type, f) => heard.set(type, f), removeEventListener: (type, f) => heard.get(type) === f && heard.delete(type) };
const document = { hidden: false, documentElement: listen };
const read = async (path, names) => (await fs.readFile(path, 'utf8')).replace(/^import .*;\r?\n/gm, '').replace(/^export (default )?/gm, '') + `\n;(${names})`;
const sandbox = { Math, THREE, HAT, BREEZE, Breeze, LITE: false, document, viewHeight: () => 830, window: { innerWidth: 1470, ...listen },
  gsap: { isTweening: () => false, ticker: { add: f => tickers.add(f), remove: f => tickers.delete(f) } } };
const WindBreaths = vm.runInNewContext(await read('src/webgl/hero/WindBreaths.js', 'WindBreaths'), sandbox);
const code = await read('src/webgl/hero/Wind.js', 'Wind');
const Wind = vm.runInNewContext(code, { ...sandbox, WindBreaths, reducedMotion: false });

const word = new THREE.Group(), letters = Array.from({ length: 5 }, () => new THREE.Group());
word.scale.setScalar(3.78);
letters.forEach((letter, i) => { letter.position.x = -100 + i * 50; word.add(letter); });
const hat = new THREE.Group(); hat.scale.setScalar(65); letters[0].add(hat);
const uniforms = { uWind: { value: 0 }, uStorm: { value: 0 }, uWindTime: { value: 0 },
  uWindDirection: { value: new THREE.Vector3(1, 0, 0) }, uHatAnchor: { value: new THREE.Vector3() } };
const mesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.ShaderMaterial({ uniforms })); hat.add(mesh);
let draws = 0;
const owner = { word, letters, bodies: [], capHeight: 70, palette: { ink: '#222222', ground: '#ffffff' }, visible: true, atRest: true,
  skillCoin: {}, render() { draws++; } };
owner.props = { owner, hat, hatMesh: mesh, group: new THREE.Group(), addHatShade() {}, setHatShade() {} };
word.add(owner.props.group);
const flight = owner.props.hatFlight = new HatFlight(owner.props); flight.prepare(); flight.reset();
const rope = { uBreeze: { value: new THREE.Vector2() }, uSway: { value: new THREE.Vector2() }, uTails: { value: new THREE.Vector2(.06, .05) }, ends: [-120, 120] };
const wind = new Wind(owner, hat, uniforms, rope), home = hat.position.clone(), stood = letters.map(l => l.position.clone());
const seconds = (s, each = () => {}) => { for (let i = 0; i < s * 60; i++) { wind.tick(0, 1000 / 60); each(i); } };
try {
  let swing = 0, seen = 0, breaths = 0, last = null, rocked = 0, flights = 0, flying = false; const on = new Set();
  seconds(150, i => {
    const p = wind.breaths.mesh.geometry.getAttribute('position').array;
    if (i % 30 === 0) assert.ok(p.every(Number.isFinite), 'Every straw is finite');
    seen += wind.breaths.mesh.visible; if (wind.breaths.breath !== last) { last = wind.breaths.breath; breaths++; } swing = Math.max(swing, Math.abs(rope.uSway.value.x));
    if (flight.flight && !flying) { flights++; assert.ok(Math.abs(wind.breaths.at(wind.hatAt().x, wind.now)) < .2 && wind.breaths.breath.dir === flight.flight.dx, 'As the breath gets to it, and the way that goes'); }
    flying = Boolean(flight.flight); on.add(flight.current);
    letters.forEach((l, n) => assert.ok(l.position.equals(stood[n]) && l.rotation.z === 0, 'The word does not move'));
    if (!flight.flight) {
      const s = flight.spots[flight.current]; rocked = Math.max(rocked, Math.abs(wind.lean.a));
      assert.ok(s.anchor.clone().multiply(hat.scale).applyQuaternion(hat.quaternion).add(hat.position).distanceTo(s.contact) < 1e-6, 'It rocks on its letter, and stays on it');
    }
  });
  assert.ok(breaths > 20 && breaths < 50, `A breath of it, and soon another: ${breaths} in 150 s`);
  assert.ok(seen / 60 > 15 && seen / 60 < 90, `Straw now and then: ${seen / 60} of 150 s`);
  assert.ok(swing > 1.5 && swing < 12 && rocked > .015 && rocked < .09, `Gently: ${[swing, rocked]}`);
  assert.ok(flights >= 6 && flights <= 15 && on.size > 1, `The hat goes from letter to letter: ${[flights, on.size]}`);
  assert.equal(heard.size, 0, 'The mouse moves none of it');

  // Scrolling away: it dies down, and nothing new begins.
  owner.props.hatWorn = .3; seconds(.1);
  assert.ok(!rope.uBreeze.value.y && !rope.uSway.value.x); assert.equal(wind.breaths.mesh.visible, false);
  letters.forEach((l, i) => assert.ok(l.position.distanceTo(stood[i]) < 1e-9)); draws = 0;
  seconds(5); assert.equal(draws, 0, 'Nor drawn'); owner.props.hatWorn = 0;
  // Put away, everything stands as it stood, and nothing moves.
  seconds(12); owner.offstage = true; wind.tick(0, 16); assert.equal(uniforms.uWind.value, 0); draws = 0; seconds(3); assert.equal(draws, 0);
  letters.forEach((l, i) => assert.ok(l.position.distanceTo(stood[i]) < 1e-9, 'Put away, the letters stand as they stood'));
  // Put away as it flies, it is on the letter it was going to when it is seen again, and stays there; and from the last it can go back.
  owner.offstage = false; let to = null;
  for (let i = 0; i < 40 * 60 && to === null; i++) { wind.tick(0, 1000 / 60); if (flight.flight?.time > 1) to = flight.flight.to; }
  assert.ok(to > 0 || to === 0); owner.offstage = true; wind.tick(0, 16);
  assert.ok(!flight.flight && flight.current === to && hat.position.distanceTo(flight.spots[to].position) < 1e-6, 'Where it was going');
  owner.offstage = false; seconds(1); assert.equal(flight.current, to, 'And still there');
  flight.current = 3; flight.rest(flight.spots[3], 0); wind.reset(); assert.equal(wind.breeze.dir, -1);
  wind.reset(); flight.reset(); assert.ok(hat.position.distanceTo(home) < 1e-8);
} finally { wind.dispose(); mesh.geometry.dispose(); mesh.material.dispose(); }
assert.equal(tickers.size, 0); assert.equal(heard.size, 0); assert.equal(owner.props.group.children.length, 0);
const quiet = new (vm.runInNewContext(code, { ...sandbox, WindBreaths, reducedMotion: true }))(owner, hat, uniforms, rope);
quiet.reset(); quiet.dispose(); assert.equal(quiet.breaths, undefined); assert.equal(tickers.size, 0); assert.equal(heard.size, 0);
console.log('Wind: breaths of a breeze, a still word, the hat rocking and carried, scroll, pause, reduced motion and cleanup passed.');
