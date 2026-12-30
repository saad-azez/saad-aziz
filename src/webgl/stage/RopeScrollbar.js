import * as THREE from 'three';
import { INK, ROPE_OUTLINE, ROPE_FRAGMENT } from '../hero/Props.js';
import { reducedMotion } from '../../brand/motion.js';
import { scrollToY } from '../../lib/smoothScroll.js';
import { viewHeight, pageHeight } from '../../lib/viewport.js';
import { pixelRatio } from '../../lib/device.js';
import { ropeTransition, DISSOLVE_VERTEX, ROPE_WEAR } from './ropeDissolve.js';
import { WEAR_SOLID, WEAR_FINE } from '../wear.glsl.js';
import { RING } from './ReviewRing.js';
import { clamp } from '../../lib/math.js';
import RopeKnots from './ropeKnots.js';

/**
 * Two stationary instances of the same rope. The one on the word is worn away
 * where it is, and the narrow rail worn into being on the edge of the screen, as
 * the ring of reviews round the coin comes and goes (webgl/wear.glsl). Nothing
 * travels across the screen. It is all the scroll's, so stopping freezes it and
 * scrolling back restores every strand.
 *
 * In the work, once a project is open (stage.tightrope, 0 → 1 with the
 * scroll), the same again: the rail is worn away where it is, on the edge of
 * the screen, and a third instance worn in, lying straight across
 * the rope's lane (`.work__rope`, stage.work.rope), for the coin to walk; it
 * sags there, and under the coin's weight where the coin stands (placeLine).
 * Once it has gathered there, each end ties itself off round its post (ropeKnots).
 */
const EDGE = 9;
const DIAMETER = 4;
const THUMB_MIN = .16;
/** A rope longer than this (px: two panes of the ring) goes one stretch after another, each starting so much later. */
const LONG = RING.pane * 2, STAGGER = .72;
const smooth = t => t * t * (3 - 2 * t);
// On the full screen's height (lib/viewport), so it never jumps as a phone's address bar comes and goes.
const railBounds = () => {
  const H = viewHeight();
  const span = Math.min(200, Math.max(120, H * .24), H * .6);
  return { top: (H - span) / 2, span };
};

const FRAGMENT = ROPE_FRAGMENT
  .replace('uniform float uReveal,', 'uniform float uThumb0, uThumb1, uThumbOn;\nuniform vec3 uBand, uBandShade, uInk;\nuniform float uReveal,')
  .replace('void main() {', `${WEAR_SOLID}\n${ROPE_WEAR}\nvoid main() {`)
  .replace('  gl_FragColor = vec4(color, 1.0);', /* glsl */ `
  float edge = .008;
  float band = smoothstep(uThumb0 - edge, uThumb0, vAlong)
    * (1.0 - smoothstep(uThumb1, uThumb1 + edge, vAlong)) * uThumbOn;
  if (band > 0.0 && vHair < .5) {
    vec3 twine = mix(uBandShade, uBand, smoothstep(-.2, .25, lambert));
    float turns = fract(vS / uR * 2.2 + atan(vRoll.y, vRoll.x) / 6.28318);
    twine = mix(twine, uInk, (1.0 - smoothstep(0.0, .16, turns)) * .65);
    color = mix(color, twine, band);
  }
  gl_FragColor = wornRope(color, vAlong);`);

const OUTLINE_FRAGMENT = /* glsl */ `
uniform vec3 uInk;
uniform float uReveal;
varying float vAlong;
${WEAR_SOLID}
${ROPE_WEAR}
void main() {
  if (vAlong > uReveal) discard;
  gl_FragColor = wornRope(uInk, vAlong);
  #include <colorspace_fragment>
}
`;

export default class RopeScrollbar {
  constructor(stage) {
    this.stage = stage;
    this.group = new THREE.Group();
    this.group.visible = false;
    stage.uiScene.add(this.group);
    this.thumb = { u0: 0, u1: 1 };
    /** The edge it is worn away at: the page's accent, as the ring of reviews'. */
    this.burn = { value: new THREE.Color() };
    this.buildDom();
  }

  adopt(props) {
    if (!props.rope || props.rope === this.source) return;
    this.dropMeshes();
    this.source = props.rope;
    this.props = props;
    const [body, hull] = props.rope.children;
    const shared = body.material.uniforms;
    const make = rail => {
      const common = {
        uRail: { value: rail ? 1 : 0 }, uSpan: { value: 200 },
        uScale: { value: 1 }, uDissolve: { value: rail ? 1 : 0 },
        uPx: { value: 1 }, uStagger: { value: 0 }, uBurn: this.burn,
        uLoad: { value: 0 }, uLoadS: { value: .5 }, uDroop: { value: 0 }, uLoose: { value: 0 },
        uDip: shared.uDip, uDipS: shared.uDipS, uDipW: shared.uDipW,
        uBreeze: shared.uBreeze, uSway: shared.uSway, uTails: shared.uTails,
        uReveal: shared.uReveal, uR: shared.uR,
      };
      const material = new THREE.ShaderMaterial({
        vertexShader: DISSOLVE_VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide, transparent: true, forceSinglePass: true,
        uniforms: {
          ...shared, ...common, uOutline: { value: 0 },
          uThumb0: { value: 0 }, uThumb1: { value: 0 }, uThumbOn: { value: 0 },
          uBand: { value: new THREE.Color('#c91d45') }, uBandShade: { value: new THREE.Color('#86122f') },
          uInk: { value: new THREE.Color(INK) },
        },
      });
      const outline = new THREE.ShaderMaterial({
        vertexShader: DISSOLVE_VERTEX, fragmentShader: OUTLINE_FRAGMENT, side: THREE.BackSide, transparent: true,
        uniforms: { ...common, uOutline: { value: ROPE_OUTLINE }, uInk: { value: new THREE.Color(INK) } },
      });
      const group = new THREE.Group();
      group.add(new THREE.Mesh(body.geometry, material), new THREE.Mesh(hull.geometry, outline));
      group.traverse(object => { object.frustumCulled = false; });
      group.visible = false;
      return { group, material, outline, common };
    };
    this.inHero = make(false);
    props.group.add(this.inHero.group);
    this.onStage = make(true);
    this.onRope = make(true);
    this.onRope.group.rotation.z = Math.PI / 2;
    this.group.add(this.onStage.group, this.onRope.group);
    // The knots at the posts, in the rope's own make.
    const look = {};
    for (const name of ['uHigh', 'uLight', 'uMid', 'uDark', 'uGroove', 'uHair', 'uTwist', 'uR', 'uGroove0', 'uGroove1']) look[name] = shared[name];
    this.knots = new RopeKnots(look, props.ropeRadius, INK);
    this.group.add(this.knots.group);
    const hero = this.stage.hero;
    this.stage.warm(hero.scene, this.inHero.group, hero.renderer, hero.camera);
    this.stage.warm(this.stage.uiScene, this.onStage.group);
    this.stage.warm(this.stage.uiScene, this.onRope.group);
    this.stage.warm(this.stage.uiScene, this.knots.group);
  }

  dropMeshes() {
    for (const part of [this.inHero, this.onStage, this.onRope]) {
      if (!part) continue;
      part.group.parent?.remove(part.group);
      part.material.dispose(); part.outline.dispose();
    }
    this.knots?.dispose();
    this.knots = null;
    this.inHero = this.onStage = this.onRope = this.source = null;
    this.lastKey = this.layoutKey = this.lineKey = null;
  }

  /** Geometry stays fixed. Only uniforms change during the transition. */
  update(progress) {
    const hero = this.stage.hero;
    const props = hero?.props;
    if (props?.rope && props.rope !== this.source) this.adopt(props);
    if (!this.source || !props.revealStarted) { this.setDom(false); return false; }
    const p = clamp(progress, 0, 1);
    this.lastP = p;
    const { erase, reveal } = ropeTransition(p, reducedMotion);
    const W = window.innerWidth, H = viewHeight();
    const max = Math.max(1, pageHeight() - H);
    const size = clamp(H / pageHeight(), THUMB_MIN, .45);
    const u0 = clamp(window.scrollY / max, 0, 1) * (1 - size);
    const view = hero.word.scale.x * hero.camera.zoom;
    const dpr = pixelRatio();
    const accent = this.stage.palette.accent;
    const layoutKey = `${W}|${H}|${view}|${dpr}|${accent}`;
    // In the work: how far it has gone into the copy as the tightrope, and where that is.
    const tight = this.stage.tightrope ?? 0, line = this.stage.ropeLine();
    const key = `${p}|${u0}|${size}|${layoutKey}|${tight}|${line ? 1 : 0}`;
    const changed = this.lastKey !== key;
    this.lastKey = key;
    if (layoutKey !== this.layoutKey) {
      this.layoutKey = layoutKey;
      const { top, span } = railBounds();
      // Pixel-space rail is independent of the hero camera's rotation/zoom.
      this.rail = { x: W - EDGE, y: top, span };
      const scale = DIAMETER / (2 * (props.ropeRadius + ROPE_OUTLINE));
      this.burn.value.set(accent);
      this.inHero.common.uPx.value = view * WEAR_FINE;
      this.inHero.common.uStagger.value = STAGGER;
      for (const part of [this.onStage, this.onRope]) {
        part.material.uniforms.uScale.value = scale;
        part.outline.uniforms.uOutline.value = ROPE_OUTLINE * scale;
      }
      this.knots.setScale(scale, ROPE_OUTLINE * scale);
    }
    // Into the copy: the rail is worn away on the edge as the hero's rope was, and the tightrope worn in across the lane.
    const across = ropeTransition(line ? tight : 0, reducedMotion);
    const original = p === 0;
    const dissolving = p > 0 && erase < 1;
    const onEdge = reveal > 0 && across.erase < 1;
    const onLine = Boolean(line) && across.reveal > 0;
    const heroChanged = props.rope.visible !== original || this.inHero.group.visible !== dissolving;
    props.rope.visible = original;
    this.inHero.group.visible = dissolving;
    this.onStage.group.visible = onEdge;
    this.onRope.group.visible = onLine;
    // Tied off at the posts once it has gathered across the copy all the way and the posts are up (they come in with
    // the project's details: Work.css .work__tools); let go as it starts to leave.
    const postsUp = (this.stage.shown?.details ?? 1) > .85;
    const knotting = this.knots.step(onLine && across.reveal >= .999 && postsUp, onLine);
    this.group.visible = onEdge || onLine;
    if (changed) {
      const rail = this.rail;
      this.onStage.group.position.set(rail.x, -rail.y, 0);
      this.onStage.material.uniforms.uSpan.value = rail.span;
      this.inHero.material.uniforms.uDissolve.value = erase;
      // Gone from the edge either way: not yet come from the hero, or gone on into the copy.
      this.onStage.material.uniforms.uDissolve.value = Math.max(1 - reveal, across.erase);
      this.onRope.material.uniforms.uDissolve.value = 1 - across.reveal;
      const band = this.onStage.material.uniforms;
      band.uThumb0.value = u0;
      band.uThumb1.value = u0 + size;
      band.uThumbOn.value = smooth(clamp((reveal - .55) / .45, 0, 1));
      this.thumb = { u0, u1: u0 + size };
    }
    const placed = this.placeLine(window.scrollY);
    if (heroChanged || (dissolving && changed)) hero.render();
    // A scrollbar to drag only on the edge, not as the tightrope.
    this.setDom(reveal >= .98 && tight < .05);
    return changed || heroChanged || placed || knotting;
  }

  /**
   * The tightrope where it is this frame (stage.ropeLine: risen with the copy
   * as it comes in), and sagging as it does under the coin (stage.walk). Asked
   * again by the stage once the coin has moved, so the two never part. Returns
   * whether it moved.
   */
  placeLine(scroll) {
    const line = this.stage.ropeLine();
    if (!this.onRope || !line) return false;
    const walk = this.stage.walk, pin = this.stage.pinOffset(scroll);
    const values = [line.x0, -(line.y + pin), Math.max(40, line.x1 - line.x0), walk.dip, walk.c, walk.droop, walk.loose];
    const key = values.join('|');
    if (key === this.lineKey) return false;
    this.lineKey = key;
    const u = this.onRope.material.uniforms;
    this.onRope.group.position.set(values[0], values[1], 0);
    this.knots?.place(values[0], values[0] + values[2], values[1]);
    u.uSpan.value = values[2];
    u.uStagger.value = values[2] > LONG ? STAGGER : 0;
    u.uLoad.value = walk.dip;
    u.uLoadS.value = walk.c;
    u.uDroop.value = walk.droop;
    u.uLoose.value = walk.loose;
    return true;
  }

  /* ----- dragging ----------------------------------------------------- */

  buildDom() {
    const el = document.createElement('div');
    el.className = 'rope-scrollbar';
    el.setAttribute('aria-hidden', 'true');
    document.body.append(el);
    this.el = el;
    const toU = y => { const { top, span } = railBounds(); return clamp((y - top) / span, 0, 1); };
    let dragging = false;
    const scrollToThumb = u0 => {
      const size = this.thumb.u1 - this.thumb.u0;
      const max = Math.max(1, pageHeight() - window.innerHeight);
      scrollToY(clamp(u0 / Math.max(1e-6, 1 - size), 0, 1) * max, { immediate: dragging });
    };
    el.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      event.preventDefault();
      const u = toU(event.clientY);
      const size = this.thumb.u1 - this.thumb.u0;
      // On the band: drag it from where it was taken. Elsewhere: jump there, centred.
      const onBand = u >= this.thumb.u0 && u <= this.thumb.u1;
      const grab = onBand ? u - this.thumb.u0 : size / 2;
      // A click on the rope glides there; dragging the band follows the hand exactly.
      dragging = false;
      if (!onBand) scrollToThumb(u - grab);
      dragging = this.dragging = true;
      el.setPointerCapture(event.pointerId);
      el.classList.add('is-dragging');
      const move = e => scrollToThumb(toU(e.clientY) - grab);
      const up = () => {
        dragging = this.dragging = false;
        el.classList.remove('is-dragging');
        if (el.hasPointerCapture(event.pointerId)) el.releasePointerCapture(event.pointerId);
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', up);
        el.removeEventListener('pointercancel', up);
        el.removeEventListener('lostpointercapture', up);
      };
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('lostpointercapture', up);
    });
  }

  setDom(active) {
    const { top, span } = railBounds();
    const boundsKey = `${top}|${span}`;
    if (boundsKey !== this.domBounds) {
      this.domBounds = boundsKey;
      this.el.style.top = `${top - 8}px`;
      this.el.style.height = `${span + 16}px`;
    }
    if (this.domActive === active) return;
    this.domActive = active;
    this.el.classList.toggle('is-active', active);
  }

  dispose() {
    if (this.props?.rope) this.props.rope.visible = this.props.revealStarted;
    this.dropMeshes();
    this.stage.uiScene.remove(this.group);
    this.el.remove();
  }
}
