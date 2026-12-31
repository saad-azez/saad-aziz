import * as THREE from 'three';
import gsap from 'gsap';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import typeface from './saadi.typeface.json';
import { WORDMARK } from './wordmark.paths.js';
import { createSolidMaterial, paintSolid } from './materials.js';
import { createBackdrop, createBackdropCopy, paintBackdrop } from '../backdrop.js';
import { brandPalette, onSchemeChange } from '../../brand/palette.js';
import { reducedMotion } from '../../brand/motion.js';
import SignatureSequence from './SignatureSequence.js';
import { recoverContext } from '../contextRecovery.js';
import { onParallax, aim, deepen, lensDistance } from '../../lib/parallax.js';
import Props from './Props.js';
import LiquidDot from './LiquidDot.js';
import SkillCoin from './SkillCoin.js';
import { INTRO, markIntroSeen } from '../../brand/intro.js';
import { viewHeight, onScreenResize } from '../../lib/viewport.js';
import { pixelRatio } from '../../lib/device.js';
import { warmGently } from '../gpuWork.js';
import { adaptiveShapes } from './adaptiveShapes.js';
import { perf } from '../../lib/perf.js';

const REST_TURN = 0;
/** How far the camera stands from the word's centre. */
const CAMERA_DISTANCE = 1200;
/** How far the word can be zoomed out and in. */
// Extrude once; render during the entrance, then only when the view changes.
export default class WordmarkScene {
  /** Empty until `building` has been run through. */
  constructor(canvas) {
    this.canvas = canvas;
  }

  /** The scene made, in parts (lib/turns): a generator, yielding between them. */
  *building() {
    const { canvas } = this;
    this.restTurn = REST_TURN;
    this.palette = brandPalette();
    this.handleResize = this.handleResize.bind(this);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    perf.renderer('hero', this.renderer);
    this.renderer.setPixelRatio(pixelRatio());
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 2000);
    this.camera.position.z = 600;
    this.backdrop = createBackdrop(this.palette);
    this.backdropSource = this.backdrop.material;
    this.flushDraw = () => { this.drawQueued = false; this.draw(); };
    // Not drawn: the canvas is clear and the page's one CSS lit wall (global.css) shows through it.
    this.backdrop.visible = false;
    this.scene.add(this.backdrop);
    this.material = createSolidMaterial(this.palette);
    this.word = new THREE.Group();
    this.scene.add(this.word);
    this.letters = [];
    this.bodies = [];
    this.font = new FontLoader().parse(typeface);
    this.gap = WORDMARK.capHeight * .018;
    const gap = this.gap;
    let cursor = 0;
    yield;
    for (const letter of WORDMARK.letters) {
      const glyph = new THREE.Group();
      glyph.name = letter.char;
      const shapes = this.font.generateShapes(letter.fontChar, WORDMARK.fontSize);
      if (letter.char === 'i') {
        // Replace only the font's upper contour with a bevelled circular disc.
        const bounds = shapes.map(shape => new THREE.Box2().setFromPoints(shape.getPoints()));
        const dotIndex = bounds.findIndex(box => box.max.y === Math.max(...bounds.map(item => item.max.y)));
        const box = bounds[dotIndex];
        const centre = box.getCenter(new THREE.Vector2());
        const radius = (box.max.x - box.min.x) / 2;
        const circle = new THREE.Shape();
        circle.absarc(0, 0, radius - .35, 0, Math.PI * 2, false);
        const dot = new THREE.ExtrudeGeometry(circle, {
          depth: 2, bevelEnabled: true, bevelThickness: .35,
          bevelSize: .35, bevelSegments: 3, curveSegments: 32,
        });
        // Centred in the letter's thickness: the disc is 2 deep (0 to 2), the stem is centred on 0.
        dot.translate(centre.x, centre.y, -1);
        this.dot = new THREE.Mesh(dot, this.material);
        glyph.add(this.dot);
        shapes.splice(dotIndex, 1);
      }
      // Each curve cut only as finely as its bend needs (never more than the 36 pieces it had): a third fewer triangles,
      // the same outline and shading (adaptiveShapes).
      const geometry = new THREE.ExtrudeGeometry(adaptiveShapes(shapes), {
        depth: 5, bevelEnabled: true, bevelThickness: .45,
        bevelSize: .06, bevelSegments: 3,
      });
      // Font contours already use upward Y; center the extrusion on Z.
      geometry.translate(0, 0, -2.5);
      const body = new THREE.Mesh(geometry, this.material);
      glyph.add(body);
      this.bodies.push(body);

      // Each letter pivots around itself; the coin dot travels with its stem.
      const centre = new THREE.Box3().setFromObject(glyph).getCenter(new THREE.Vector3());
      glyph.children.forEach(mesh => mesh.geometry.translate(-centre.x, -centre.y, -centre.z));
      // Kept so a point in the type's own coordinates can be found on the letter (see Props).
      glyph.userData.centre = centre.clone();
      glyph.position.y = centre.y;
      glyph.rotation.y = REST_TURN;
      const bounds = new THREE.Box3().setFromObject(glyph);
      // Use the visible bounds after the slight turn, including the bevels,
      // rather than the font's unequal side bearings and kerning pairs.
      glyph.position.x = cursor - bounds.min.x;
      cursor += bounds.max.x - bounds.min.x + gap;
      this.word.add(glyph);
      this.letters.push(glyph);
      yield;
    }
    const centre = new THREE.Box3().setFromObject(this.word).getCenter(new THREE.Vector3());
    this.letters.forEach(glyph => glyph.position.sub(centre));
    this.restY = this.letters.map(glyph => glyph.position.y);
    this.restX = this.letters.map(glyph => glyph.position.x);
    // (Where each stands, whatever is moving it: the hat's seats and the wind are measured from it.)
    this.letters.forEach(glyph => { glyph.userData.stood = glyph.position.clone(); });
    const stem = this.letters.at(-1).children[1];
    stem.geometry.computeBoundingBox();
    this.dot.geometry.computeBoundingBox();
    // Use the flat A's baseline/cap line, including the coin, for both I and i.
    this.bodies[1].geometry.computeBoundingBox();
    const reference = this.bodies[1].geometry.boundingBox;
    const glyph = this.letters[4];
    const bottom = reference.min.y + this.restY[1] - glyph.position.y;
    const top = reference.max.y + this.restY[1] - glyph.position.y;
    const dotBox = this.dot.geometry.boundingBox;
    const dotCenter = dotBox.getCenter(new THREE.Vector3());
    const radius = (dotBox.max.x - dotBox.min.x) / 2;
    const readableRadius = radius * 1.65;
    this.dot.geometry.translate(-dotCenter.x, -dotCenter.y, 0);
    this.dot.geometry.scale(1.65, 1.65, 1);
    this.dot.geometry.translate(dotCenter.x, top - readableRadius, 0);
    this.dot.geometry.computeBoundingBox();
    const stemTop = top - readableRadius * 2 - 3.7;
    const oldBox = stem.geometry.boundingBox;
    const positions = stem.geometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const t = (positions.getY(i) - oldBox.min.y) / (oldBox.max.y - oldBox.min.y);
      positions.setY(i, bottom + t * (stemTop - bottom));
    }
    positions.needsUpdate = true;
    stem.geometry.computeVertexNormals();
    stem.geometry.computeBoundingBox();
    stem.geometry.computeBoundingSphere();
    this.iForm = { bottom, top, capitalScale: (top - bottom) / (stemTop - bottom) };
    this.dotContact = stem.geometry.boundingBox.max.y - this.dot.geometry.boundingBox.min.y;
    this.extents = new THREE.Box3().setFromObject(this.word);
    this.liquidDot = new LiquidDot(this);
    this.skillCoin = new SkillCoin(this);
    yield;
    this.sequence = new SignatureSequence(this);
    yield* this.sequence.building();
    // The hat and the rope: hidden through the entrance, revealed at rest.
    this.letterDepth = 5;
    this.capHeight = WORDMARK.capHeight;
    this.atRest = false;
    yield;
    this.props = new Props(this);
    this.stopScheme = onSchemeChange(() => {
      this.palette = brandPalette();
      paintSolid(this.material, this.palette);
      paintBackdrop(this.backdropSource, this.palette);
      this.sequence.paintPalette();
      this.skillCoin.paint();
      this.render();
    });
  }

  mount() {
    // The page's parallax: drawn again on each step of it, while the word is in view.
    this.stopParallax ??= onParallax(() => { if (this.visible && !this.offstage && !this.suspended) this.render(); });
    this.stopResize ??= onScreenResize(this.handleResize);
    window.addEventListener('quality', this.handleResize);
    // A context the browser took away and gave back: the baked backdrop is empty, and nothing else would draw (contextRecovery.js).
    this.stopRecovery ??= recoverContext(this.renderer, () => {
      if (this.disposed) return;
      this.backdropKey = null;
      this.handleResize();
      this.renderNow();
    });
    this.handleResize();
  }

  /**
   * Everything the first screen will draw, compiled and uploaded while the loader is still up, a piece a frame
   * (gpuWork.js): the word in every state of its entrance, the hat and the rope (once their models are in), and the
   * stage's rope that takes over from it. Resolves when done; the loader is told the page is ready after that.
   */
  async prepare() {
    await this.props.loaded;
    // A frame for the stage to pick up the rope (RopeScrollbar.adopt queues its own compiling, ahead of this).
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    if (this.disposed) return;
    await warmGently(this.renderer, this.scene, this.updateViewCamera());
    if (!this.disposed) await this.props.settleHat();
  }

  /** Skip the rest of the introduction: the word at rest, the hat on, the rope in place. */
  skipIntro() {
    if (!this.visible) return;
    if (this.entrance) this.entrance.progress(1);
    this.props.finish();
  }

  /**
   * The hero is covered by the work (see stage): nothing here needs to move.
   */
  setOffstage(offstage) {
    this.offstage = offstage;
    // Nor does the browser need to composite it under what covers it.
    this.renderer.domElement.style.visibility = offstage ? 'hidden' : '';
  }

  setVisible(visible) {
    if (this.visible === visible) return;
    this.visible = visible;
    this.word.rotation.set(0, 0, 0);
    this.entrance?.kill();
    this.entrance = null;
    this.atRest = false;
    this.props.hide();
    this.word.visible = visible;
    this.sequence.reset();
    // A reader who has seen the introduction starts with the word at rest.
    this.instant = reducedMotion || INTRO.seen;
    if (visible && !this.instant) this.entrance = this.sequence.play(1.10, { full: false });
    else if (visible) { this.sequence.paint(2.9); this.rest(); }
    this.render();
  }

  /** The entrance has finished: the word is at rest, the props come out, and whoever is listening is told. */
  rest() {
    this.atRest = true;
    this.props.reveal({ instant: reducedMotion, hatInstant: this.instant });
    markIntroSeen();
    this.onRest?.();
  }

  /** The word's room; `floor`: the top of the copy under it, which the rope's ends hang clear of. */
  setBand(top, bottom, left, right, floor = Infinity) {
    if (!(bottom > top) || !(right > left)) return;
    const was = this.band;
    // (Measured again and found where it was: the canvas is not laid out and drawn again for that.)
    if (was && was.top === top && was.bottom === bottom && was.left === left && was.right === right && was.floor === floor) return;
    this.band = { top, bottom, left, right, floor };
    this.handleResize();
    this.props?.fitRope();
  }

  handleResize() {
    // The full screen's height (lib/viewport), as the canvas is (Hero.css): a phone's address bar coming and going stretches nothing.
    const width = window.innerWidth, height = viewHeight();
    // (Put away by the stage while something covers the screen: DotStage suspend brings it back.)
    if (this.suspended) return;
    this.renderer.setPixelRatio(pixelRatio());
    this.renderer.setSize(width, height, false);
    this.backdropSource.uniforms.uAspect.value = width / height;

    const size = this.extents.getSize(new THREE.Vector3());
    const band = this.band ?? { top: 0, bottom: height, left: 0, right: width };
    // Sit on the viewport's centre line when the band allows it, but never so
    // near the band's edge that the word keeps less than 70% of the room — a
    // tall footer on a short screen would otherwise crush it.
    const keep = (band.bottom - band.top) * .35;
    const centreY = height / 2 > band.top && height / 2 < band.bottom
      ? Math.min(Math.max(height / 2, band.top + keep), band.bottom - keep)
      : (band.top + band.bottom) / 2;
    const room = Math.max(0, 2 * Math.min(centreY - band.top, band.bottom - centreY));
    this.word.scale.setScalar(Math.min((band.right - band.left) * (width < height ? .74 : .64) / size.x, room * .92 / size.y));
    this.word.position.set((band.left + band.right) / 2 - width / 2, height / 2 - centreY, 0);
    // The camera faces the word (turned a little toward the pointer by the page's parallax: updateViewCamera), and
    // the view is shifted back so the word is drawn where it was placed, in the middle of its band.
    const { x: wx, y: wy } = this.word.position;
    this.camera.left = -width / 2 - wx; this.camera.right = width / 2 - wx;
    this.camera.top = height / 2 - wy; this.camera.bottom = -height / 2 - wy;
    // (As much before the word as behind it: `deepen` needs its depth to be the middle one.)
    this.camera.near = .1; this.camera.far = CAMERA_DISTANCE * 2 - .1;
    this.lens = lensDistance(height);
    this.updateViewCamera();
    this.renderNow();
  }

  /**
   * The dot of the i, in page pixels: its centre and its radius. The hero's
   * canvas sits at the top of the page, so screen and page agree at scroll 0.
   * The stage (webgl/stage) asks for this when it takes the dot over. As seen from straight in front: the stage turns
   * what it draws there by the page's parallax itself.
   */
  dotPoint() {
    this.word.updateMatrixWorld(true);
    const camera = this.updateViewCamera(0);
    const box = new THREE.Box3().setFromObject(this.dot);
    const worldCentre = box.getCenter(new THREE.Vector3());
    const centre = worldCentre.clone().project(camera);
    const edge = worldCentre.clone().add(new THREE.Vector3(box.getSize(new THREE.Vector3()).x / 2, 0, 0)
      .applyQuaternion(camera.quaternion)).project(camera);
    return { x: (centre.x + 1) / 2 * window.innerWidth, y: (1 - centre.y) / 2 * viewHeight(),
      r: Math.abs(edge.x - centre.x) * window.innerWidth / 2 };
  }

  /** While the stage carries the dot, the hero does not draw its own. */
  setDotHidden(hidden) {
    this.dotHidden = hidden;
    this.liquidDot.syncVisibility();
    this.render();
  }

  /** The camera to draw with: facing the word, turned a little toward the pointer (lib/parallax), and through the same lens as the rest of the page. */
  updateViewCamera(amount = 1) {
    aim(this.camera, this.word.position, CAMERA_DISTANCE, amount);
    deepen(this.camera, this.word.position, this.lens ?? CAMERA_DISTANCE);
    return this.viewCamera = this.camera;
  }

  /**
   * Ask for the scene to be drawn: once, at the end of this frame, however many things moved in it. (The entrance's
   * tweens each asked for their own, up to four draws of the whole scene a frame, of which only the last was seen.)
   */
  render() {
    if (this.drawQueued || this.disposed) return;
    this.drawQueued = true;
    gsap.ticker.add(this.flushDraw, true);
  }

  /** Draw now: for a canvas just resized (which is blank until drawn, and could be shown so). */
  renderNow() {
    if (this.drawQueued) { gsap.ticker.remove(this.flushDraw); this.drawQueued = false; }
    this.draw();
  }

  /**
   * The backdrop never changes between draws, so it is worked out once at the canvas's exact size, and after that
   * each draw copies it pixel for pixel: one texture read a pixel, not its gradient and grain. Again when the size or
   * the scheme changes (`backdropKey`).
   */
  bakeBackdrop() {
    const { renderer, backdrop } = this;
    const size = renderer.getDrawingBufferSize(this._buffer ??= new THREE.Vector2());
    const key = `${size.x}|${size.y}|${this.palette.ground}|${this.palette.groundGlow}|${this.palette.groundEdge}`;
    if (key === this.backdropKey) return;
    this.backdropKey = key;
    this.bakedBackdrop ??= new THREE.WebGLRenderTarget(size.x, size.y, {
      depthBuffer: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    });
    this.bakedBackdrop.setSize(size.x, size.y);
    this.backdropCopy ??= createBackdropCopy(this.bakedBackdrop.texture);
    this.backdropScene ??= new THREE.Scene();
    const bake = new THREE.Mesh(backdrop.geometry, this.backdropSource);
    bake.frustumCulled = false;
    this.backdropScene.clear();
    this.backdropScene.add(bake);
    const target = renderer.getRenderTarget();
    renderer.setRenderTarget(this.bakedBackdrop);
    renderer.render(this.backdropScene, this.camera);
    renderer.setRenderTarget(target);
    backdrop.material = this.backdropCopy;
  }

  draw() {
    // (Not while the stage has put the drawing away: DotStage suspend.)
    if (this.disposed || this.renderer.getSize(this._size ??= new THREE.Vector2()).x <= 1) return;
    this.props?.updateHatShade();
    this.renderCount = (this.renderCount ?? 0) + 1;
    this.liquidDot?.syncVisibility();
    this.skillCoin?.sync();
    this.renderer.render(this.scene, this.updateViewCamera());
  }

  dispose() {
    this.disposed = true;
    this.entrance?.kill();
    this.props.dispose();
    this.skillCoin.dispose();
    this.liquidDot.dispose();
    this.stopResize?.();
    window.removeEventListener('quality', this.handleResize);
    this.stopRecovery?.();
    this.stopParallax?.();
    this.stopScheme();
    this.word.traverse(object => { object.geometry?.dispose(); });
    this.sequence.dispose();
    this.material.dispose();
    gsap.ticker.remove(this.flushDraw);
    this.backdrop.geometry.dispose();
    this.backdropSource.dispose();
    this.backdropCopy?.dispose();
    this.bakedBackdrop?.dispose();
    this.renderer.dispose();
  }
}
