import * as THREE from 'three';
import gsap from 'gsap';
import { SURFACE_LIGHTING } from '../hero/lighting.glsl.js';
import { createSolidMaterial, paintSolid } from '../hero/materials.js';
import { brandPalette, onSchemeChange } from '../../brand/palette.js';
import { reducedMotion } from '../../brand/motion.js';
import RopeScrollbar from './RopeScrollbar.js';
import ReviewRing from './ReviewRing.js';
import { Band } from './Band.js';
import { Medal } from './Medal.js';
import { Puzzle } from './PuzzleBoard.js';
import { processTransition, wordTurn } from './processTransition.js';
import { coinWords, loadWordsFace, MINE, YOURS } from './coinWords.js';
import { moreTransition, MORE, JOIN, joinTransition } from './moreTransition.js';
import { coinTransition, splitAt, ROW, FLIGHT } from './coinTransition.js';
import { aboutTransition, aboutFaces, LINE, ABOUT_SCROLL, WHEEL } from './aboutTransition.js';
import { markCanvas, morphField, MORPH, isDark, hasMark, COIN_SKILLS, MONOGRAM, PORTRAIT, MESH, ASCII, portraitPhoto, asciiAtlas, PORTRAIT_PLAIN, PORTRAIT_MASK } from '../coinMarks.js';
import { startTour, stepTour, endTour, tourShown, tourFooting, stationAt, HIGH_TIME, TOSS } from './ropeTour.js';
import { warmGently, uploadGently, afterLoader, siteSettled } from '../gpuWork.js';
import { carry, carrying, keepPage, linking, pageHeld, pageKept, stopFlick, wheeling } from '../../lib/smoothScroll.js';
import { perf } from '../../lib/perf.js';
import Book, { itemAt, ringSize, VIEW, PAGE_ASPECT, COVER_LIFT, BOOK as MAKE } from './Book.js';
import { coverColours, COVER_STICKER } from './bookCovers.js';
import { makeJournalCovers, LINKS } from './journal/coverArt.js';
import Stickers from './journal/Stickers.js';
import { JOURNAL } from '../../content/journal.js';
import { landing, stepSpring } from './leafMotion.js';
import { viewHeight } from '../../lib/viewport.js';
import { LITE, pixelRatio } from '../../lib/device.js';
import DrawnState from '../drawnState.js';
import { clamp, mix } from '../../lib/math.js';
import { recoverContext } from '../contextRecovery.js';
import { onParallax, aim, FOV, lensDistance } from '../../lib/parallax.js';
import { setSectionLanding } from '../../lib/sectionLink.js';
import CoinLens from './coinLens.js';

/**
 * The stage.
 *
 * One fixed, transparent canvas over the whole page, drawn with a perspective
 * camera set so that the plane z = 0 is the screen at a pixel a unit (world
 * x, -y is the screen point). It carries the journey from the hero into the
 * work, which components/journey pins to the screen as one scene:
 *
 * The rope leaves the word and becomes the scrollbar. The coin (the i's dot)
 * comes off the i to the middle of the screen, turning, while a window opens
 * round it onto the work; the book of projects (Book.js) flies up to it from
 * below, the coin sticks to its cover, and the book opens; then the coin goes
 * to its own place among the project's tools. The hero and the work's copy
 * follow the same scroll position (coinTransition.js has the choreography).
 */

/**
 * The journey's stretches of scroll, in screens (px for START). Shared with
 * components/journey, which sizes the scene from them.
 */
/** The pace of the way in (brand/intro.js): the dissolve starts on the first wheel gesture and resolves before the coin. */
const SCROLL_PACE = { ROPE: .65, ZOOM: .72, HOLD: 0, SHUT: .8, RECEDE: .55, GAP: .06 };

/**
 * The hop between the rope and the about's card (stepHop), by the clock, not
 * the scroll: a jump scrubbed by a mouse wheel stalls in mid-air or is over in
 * a blink. The moment the reader scrolls past the end of the work, the coin
 * takes `time` s to go, off the rope as off a trampoline (TRAMPOLINE), over in an arc
 * (`height`, of a screen) turning end over end and growing, into wherever its
 * place on the card is by then, landing squashed (the last `land` of it).
 * Scrolled back above the about, it crouches where it is (the first `crouch` of it) and hops back onto the rope, which
 * takes it and throws it about a little before it stands still.
 * The jump waits for the coin to be standing on a tag, `settled` s after it
 * landed there (hopDue), so it always leaves from that spot and comes back to it.
 * So that it need not wait long, it is not tossed on along the rope while the
 * reader is on the way there (within `near` screens of the about, and scrolling
 * down in the last `coming` ms).
 * A toss it is in the middle of when it is wanted is over `hurry` times as fast.
 * The reviews' ring starts to form round its place while it is still coming (from `ring` of the way), so it lands
 * into it, and there is never an empty screen with a coin alone on it.
 * On a wheel, the coin and the page go together (smoothScroll `carry`): the moment the about's screen starts to
 * show (`wheel`: how far up it is to go, and under what it goes back, scrolled up), the coin is off and takes the page
 * with it, so it lands as its place arrives; and the same back up. The page never stops for it, and a reader who
 * turns the wheel back has it at once, the coin turning back too.
 * Moved any other way (a finger, the keys, the rope), the two sections are one step of the page (stepPassage): let go of
 * anywhere between them, the page goes on by itself to one or the other, and the coin with it, the same.
 */
const HOP = { wheel: [.02, .98], near: .6, coming: 250, time: .95, crouch: .16, height: .26, land: .13, settled: .03, hurry: 2.2, ring: .5, peek: .55 };

/**
 * The rope as the coin's trampoline, for the hop. Over the first `press` of the hop the coin drives it down (for `down`
 * of that) to `deep` of the coin's radius (px, between `least` and `most`), and it throws the coin back up, faster and
 * faster, letting go of it as it passes its own line; `kick` of that speed carries it on up past the line, and it rings
 * out on its own spring (`ring`: its frequency /s and damping /s). That is always by the clock, whatever the coin or the
 * scroll does meanwhile, so it never hangs half way. (On a wheel the coin keeps the page's own speed, `along` so much of
 * its flight.) The coin coming back down onto it drives it down at `impact` radii/s
 * (ropeTour takes it from there).
 */
const TRAMPOLINE = { press: .25, down: .5, deep: 1.25, least: 30, most: 52, kick: .8, ring: [2.9, 3.4], along: .5, impact: 15 };

/**
 * The page's step between the work and the about (stepPassage): it takes `time` s for the whole of the way, and never
 * less than `least`; it goes on the way it was moving if that was faster than `flick` px/ms, else on to the other
 * section if it had come `far` of the way there, else back. Moved by anything but a finger, once it has been still `still` ms.
 * Moving slower than that, it is left to go on, for `slow` ms at most, then taken the way it goes.
 * Once there, a move of less than `off` of the way in the first `settle` ms is Safari catching up, not the reader.
 */
const PASSAGE = { time: .95, least: .62, flick: .12, far: .1, still: 160, settle: 200, off: .03, slow: 350 };
/** How far out from its middle the contact's coin is copied, with its pieces out (of its radius): takeStill. */
const STILL = 1.6;
/** How long the page has been still before it is (ms). */
const STILL_AFTER = 180;
/** How many frames behind the page, on a touch screen, what is drawn here is seen: stepContact. */
const HANDED = 2;
/** Whether the page is moved by a finger. */
const TOUCH = LITE && !reducedMotion;

export const SCROLL = {
  /** The rope leaving the word to become the scrollbar, before anything else moves. */
  ROPE: .6,
  /** Pixels of scroll, after the rope, before the dot leaves the letter. */
  START: 16,
  /** The window opening round the coin on the i. */
  ZOOM: 1.1,
  /** Optional pause once the work is in view. */
  HOLD: .1,
  /** The book standing shut, to be picked up and turned over (k 1 → 2). */
  SHUT: .8,
  /** The book opening, the coin splitting into the tools, and the work's copy coming in (k 2 → 3). */
  RECEDE: .4,
  /** A breath at the end. */
  GAP: .1,
  /** The projects are browsed by hand, not by scroll: no scroll per project. */
  PER_PROJECT: 0,
  /** The pace of the way in, set last. */
  ...SCROLL_PACE,
  /** The work held still at its end: none, the jump into the about begins as it ends. */
  FOLD: 0,
};

export { FOV };
/**
 * Half-turns the coin makes on the i as the window opens: the hero's next
 * skill passes, and it lands on the first tool of the project on show.
 */
const TRAVEL_FLIPS = reducedMotion ? 0 : 2;
/** The row of tools: at most this many coins (the one from the i and the rest). */
const ROW_MAX = 6;
/** A change of project: the row's coins turn over one after another to the new project's tools, each in `turn` s, `stagger` s after the one before. */
const WAVE = { turn: .55, stagger: .08 };
/**
 * The book (its angle is Book.VIEW): how wide a page is at most, in the
 * room's widths and heights; and how much of the way (k) its opening takes, once the window is round it.
 * Everything it does by hand is one spring (leafMotion.js).
 */
const BOOK = { width: .8, height: .78, open: .5 };
/**
 * The shut book's way in (coinTransition FLIGHT): it flies up from below the
 * screen (`below` px past its bottom edge), head first and leaning into it,
 * turned a little and banking, and straightens as it comes to a stop in the
 * middle. Where it stands: in the middle of the room under the header (the
 * journey's shutTop), `height` of the screen's height but at most `fill` of
 * that room, and never wider than `width` of the screen. Where the lines about
 * it go above and below it (`stacked`), `stackedHeight` of the room and at
 * most `stackedWidth` of the screen's width.
 */
const ENTRY = { pitch: -.8, yaw: .45, roll: .3, bank: .14, below: 40 };
const SHUT = { height: .6, width: .6, fill: .8, stackedHeight: .6, stackedWidth: .84 };
/** The coin at its nearest, in the middle of the screen: its radius, of the screen's smaller side (and at least `times` its own). */
const NEAR = { most: .16, times: 2.5 };
/**
 * The shut book in the hand (k 1 → 2): how far it turns per px dragged
 * (across, and up and down), how far it tips at most, how fast it may spin,
 * how quickly a spin dies away, and the spring that brings it to rest square
 * on a cover (and level) once it has slowed. Let alone for `idle` seconds, it
 * comes square on whichever cover it was left nearer to, front or back, and
 * stays on it (`rest`: its turn and tip, front cover on). Only when the reader
 * scrolls on (`onward`, of the way k: more than the page stirring under a
 * finger) does it turn to its front cover, to open; that turn is a spring
 * (`face`: rad/s, damping), and `square` is how near it must be (rad) before
 * the book will open. Where on the way (k) it opens,
 * and how far it takes to turn from standing to the open book's angle.
 */
const HOLD = {
  perPx: .0085, tipPerPx: .005, tip: .6, fastest: 9, friction: 3.4, omega: 5.5, zeta: .82,
  rest: { yaw: -.28, tip: -.08 }, idle: 3, onward: .04, face: [6.5, .86], square: .04,
};
const OPEN = { at: 2, turn: .35 };
/** The coin flicked off the cover as the book opens: how high it arcs (px over its way), and how many flips. */
const LIFT = { height: 170, flips: 1 };
/**
 * The coin trapped under a sticker (or a pile of them) on the cover as the
 * book opens: it struggles for `struggle` seconds (shaking harder and harder)
 * before it breaks out and the stickers fly off it (Stickers.scatter), then it
 * goes on as the scroll says; the struggling: how far it slides in its seat
 * (of its radius) at its hardest, the stickers' bump with it (it does not rock:
 * its edge would come up through them). Breaking out it pops up off the cover (`pop`
 * of its radius at the top, over `popTime` s, `grow`ing that much bigger as it
 * comes up toward the reader), turning over once, and drops back into
 * its seat; once the stickers are home and the reader has had `settle`
 * seconds to see them land, the book may open, as the reader scrolls on
 * (gateK, GATE).
 */
const ESCAPE = { struggle: 1.6, slide: .06, pop: 4.5, popTime: .7, grow: .45, settle: .5 };
/** Once the coin is out, how long (s) the book takes to catch up with a scroll that went back up past it meanwhile. */
const UNLOCK = .6;
/**
 * The page having waited at the shut book (stepWait), it goes on by itself to the project, over `time` s: the book
 * eases open over the first `book` of it, slowing as its covers come down, and the project's copy comes in after it,
 * from `copy` of it on, before the book has quite stopped. (Run straight through on one curve, the book was open in
 * three quarters of a second and going its fastest as it landed: it slammed.)
 */
const ONWARD = { time: 3.2, book: .66, copy: .6 };
/**
 * The most the way (k) goes in a second while the book opens under the reader's scroll: as fast as it goes by itself at
 * its fastest. Scrolled faster than that, a flick had it open in a tenth of a second: it opens by itself instead (rushed).
 */
const OPEN_PACE = 1.5 * .5 / (ONWARD.time * ONWARD.book);
/** How far on the way (k) it is from the shut book (0) to the project in (1), at `t` (0 → 1) of ONWARD.time. */
const onward = t => BOOK.open * smoothStep(clamp(t / ONWARD.book, 0, 1))
  + (1 - BOOK.open) * smoothStep(clamp((t - ONWARD.copy) / (1 - ONWARD.copy), 0, 1));
/** The end of the way (k): the book open, the project in. */
const K_END = 3;
/**
 * The book let go after being held shut (gateK): it opens over the scroll the
 * reader has left, if there is at least `room` of it (in k); with less (they
 * are at the end of the page), by itself, after `wait` s, over `open` s.
 */
const GATE = { room: .08, wait: .6, open: 1.6 };
/**
 * The book shaken by the coin trapped in it (shakeBook): trembling with it as
 * it fights (`tremble` px, `roll` rad at its hardest), knocked down (`thump`
 * px, tipping `tip` rad) each time it heaves against the stickers, `knock`
 * times a second or so; then kicked as it breaks out and pressed down by its
 * weight as it drops back into its seat (`drop` px), ringing out (`ring`
 * rad/s, dying away at `decay`).
 */
const SHAKE = { tremble: 4, roll: .035, thump: 12, tip: .08, knock: 4, drop: 24, ring: 24, decay: 5.5 };
/**
 * The tightrope: the scroll rope comes into the project's copy as the book
 * opens (`from` on the way, over `span`; RopeScrollbar), tied between two
 * posts, and the coin, flicked off the cover, lands right on it and is tossed
 * along it, from one of the project's tools' tags to the next, turning up each
 * tool as it lands (ropeTour.js has the tour).
 *
 * The rope sags `droop` px at its middle by itself, and `weight` px more
 * under the coin, to a point where it stands (ropeDissolve ROPE_SAG).
 *
 * Balancing: how far it leans the way it is going (rad), how far it sways
 * standing, the knock a landing gives its lean (rad/s) and the lean's spring
 * (rad/s, damping: it rocks as it lands, and catches itself).
 */
const TIGHTROPE = {
  from: 2.02, span: .26,
  droop: 3, weight: 5,
  lean: .14, sway: .045, kick: 1.3, balance: [9, .28],
};
/** A mark changed in view off the rope (another project come round while the coin is on its way to it) is printed on from the middle out, over this long (s). */
const WIPE = { time: .55 };
/** How far the copy rises as it comes in (px; Work.css .work__copy), for the rope to rise with it. */
const COPY_RISE = 22;
/** The rope lets go of its posts from when its line is this far below the top of the screen (px), over this much more scroll. */
const LANE_OFF = { from: -50, over: 90 };
/** Half the rope's thickness on the screen (px; RopeScrollbar DIAMETER), for the coin to stand on top of it. */
const ROPE_HALF = 2;
/** The fastest the coin goes between the book, the rope and the about on its way back (screens' heights a second): easeOver. */
const FASTEST = 4.6;
const UPRIGHT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2);
/**
 * The book turning on its own: it rests on a page until the coin has been
 * along all of that project's tools (turnDue), then turns to the next over
 * `turn` seconds, slow away and slow in. Past the covers (after the last page,
 * on round to the first) the two places take `covers` of that. With no coin
 * on the rope to wait for, it rests `dwell` seconds on each page.
 */
const SPIN = { turn: 2, covers: 1.5, dwell: 3.4 };
const TAU = Math.PI * 2;
/** The turn's easing over one step: from rest, to rest. */
const spinEase = x => x - Math.sin(TAU * x) / TAU;
const spinSpeed = x => 1 - Math.cos(TAU * x);
const mod = (a, n) => ((a % n) + n) % n;
/** The lamp under the pointer: how long it takes to open wider and brighten, and to settle back (s). */
const LIT = { on: .7, off: .9 };
/**
 * The coin in the about (aboutTransition has the choreography): how many
 * times it turns end over end falling into it out of the sky, how far it leans
 * toward the pointer at rest (rad), how far it sways there by itself (rad, and
 * how fast), and how much of the way in the rope takes to leave the copy for
 * the edge again, the scrollbar.
 */
const ABOUT_COIN = { turns: 1, rope: .35 };
/**
 * From the card to the five years (aboutTransition TO_LINE), the coin rolls there, a wheel on a track: down into a dip
 * (`dip`: how far below the lower of the two places its foot goes, of the screen's height) and up into its place,
 * turning `turns` whole times as it goes, growing as it comes nearer, a little tipped back (`tilt`, of the wheel's tip)
 * as a rolling thing is; it runs on past its place and rocks back (`past` of the way), and lies back into
 * the wheel (from `lie` of the way), wobbling as it settles (`wobble`, `tipWobble`: how quickly the lean and the tip
 * swing) as a coin settling on a table does.
 *
 * And it is the reader's as it goes: it leans into the scroll (`lean` rad a screen a second, at most `most` rad) and
 * swings back upright when the scroll stops (`jig`: the spring, rad/s and damping); stopped half way, it rocks where
 * it stands (`rock` px, `rockRate` rad/s); it turns its face a little toward the pointer (`look` rad at most, `follow`
 * /s).
 */
const ROLL = {
  dip: .3, turns: 1, tilt: .28, past: .07, lie: .58, wobble: 7, tipWobble: 6,
  lean: .22, most: .32, jig: [11, .28], rock: 7, rockRate: 2.3, look: .2, follow: 4,
};
/**
 * The coin's echoes as it rolls (stepEchoes): copies of it where it was along its track, stacked close behind it as a
 * smear of coins is in a long exposure: one every `space` of its width back along the way it came, `count` at most,
 * each as big as the coin was there (`shrink` a little more each, further back) and turned as the coin is. Drawn one by one from the back, each whole over the ones behind it and the coin whole
 * over them all (render): a stack, never one through another. Out over `out` (of the way: in from, full by, going from,
 * gone by), closing up into the coin as it settles.
 */
const ECHO = { count: 12, space: .09, shrink: .985, step: .0015, out: [.02, .12, .6, .82] };
/**
 * The reviews' ring round the coin on the card, going: it folds away, all of it, before the coin moves at all.
 * Scrolling on, over the about's FOLD (aboutTransition: after the card's stretch, the coin held just as it is), the
 * fold done `done` of the way through it so the coin is still a moment longer once the ring has gone; the coin
 * jumping back to the rope, by the clock, in `shut` s. Coming, as the coin comes down onto the card (HOP ring), it is worn into
 * being over `open` s (webgl/wear.glsl: as the hero's rope is worn away), and once it is `pop` of the way there the card's
 * words pop up (components/about, data-pop), going again before it does, the same way backwards.
 */
const RING_GO = { done: .85, shut: .45, open: .9, pop: .5 };
/**
 * Down on the card, the coin turns over to him by itself, by the clock, whether or not the reader scrolls on: a
 * `wait` s after it lands, over `time` s. (Scrolling on turns it too, aboutTransition `flips`; whichever is further.)
 */
const CARD_TURN = { wait: 0, time: .7 };
/**
 * The ring the coin becomes after the process (stepBand): how far it turns round its own axis with the scroll once it
 * is formed (rad/px), and its outer radius at radius 1 (Band: so the ring is as big as its place).
 */
const BAND = { turn: .0016, outer: 1.04 };
/** What says where the reader's hand is (handleHand). */
const HAND_EVENTS = ['pointermove', 'pointerleave', 'touchstart', 'touchmove', 'touchend', 'touchcancel'];
/** The ring at rest: how it is turned (rad, about y, then x, then z: its opening to the left, leaning right), and round its axis. */
const BAND_POSE = { euler: [-.32, 1.18, -.5], spin: .4 };
/**
 * The coin in the hand, on the card. A drag turns it over once, to his other
 * side, however hard it is flicked: how far it turns per px dragged, and at
 * most (`most` half-turns, held); how far it must be turned (`flip`, rad), or
 * how fast flicked (`flick`, rad/s), to go over rather than back; the most of
 * a flick it keeps (`fastest`, rad/s) into the spring that settles it on the
 * face (rad/s, damping); and the flick a tap gives it (rad/s). Left alone it
 * turns over by itself, `every` seconds; `after` the reader has turned it,
 * that long first.
 */
const HAND = { perPx: .012, most: 1.12, flip: .3, flick: 2, fastest: 10, spring: [9, .7], tap: 7.5, every: 5, after: 9 };
// (Lower on a phone: lib/device.)
const DPR = pixelRatio;

const LIT_VERTEX = /* glsl */ `
varying vec3 vView, vNormal;
varying vec2 vUv;
varying float vBack;
void main() {
  vUv = uv;
  vBack = normal.z < 0.0 ? 1.0 : 0.0;
  vNormal = normalize(normalMatrix * normal);
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  vView = view.xyz;
  gl_Position = projectionMatrix * view;
}
`;

/**
 * A coin face: the letters' material, with the tool's official mark printed on
 * it in its own colours. Or (uMode) Saad himself, made every frame of his own
 * photograph's colours (uPhoto: him, cut out of the wall behind him, coinMarks
 * portraitPhoto), so either side is him exactly, seen at a glance:
 *
 *   1  the engineer: set in code, a fine grid of uCells characters across,
 *      the heavier the more light there is (on a light coin, uOnDark 0, the
 *      more dark), a texture over the photograph itself, sharp, so from where
 *      it is seen it is plainly his picture, and close to, it is characters;
 *   2  the artist: a low-poly mesh of him, each facet flat, the colour of his
 *      photograph at its middle, a touch lighter or darker than the next as a
 *      modelled surface is, the wire of its edges faint, laid over the
 *      photograph so his features stay sharp through it.
 */
const ASCII_RAMP = ASCII.ramp.length.toFixed(1), ASCII_ALL = (ASCII.ramp.length + ASCII.scramble.length).toFixed(1);
const FACE_FRAGMENT = /* glsl */ `
uniform vec3 uColor, uShade, uHighlight, uMark, uAsciiInk, uAsciiHot, uWallDeep, uWallLit;
uniform float uRoughness, uMarkOpacity, uMode, uOnDark, uCells, uTime, uWipe, uMorph;
uniform sampler2D uMask, uMaskOld, uGlyphs, uPhoto, uSubject, uMorphA, uMorphB;
varying vec3 vView, vNormal;
varying vec2 vUv;
${SURFACE_LIGHTING}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec4 engineer(vec2 uv) {
  vec2 grid = uv * uCells, cell = floor(grid), local = fract(grid);
  // The character's colour: his, averaged over its cell; and its weight, by how light (or dark) that is.
  vec4 tone = texture2D(uPhoto, (cell + .5) / uCells, 2.5);
  float light = dot(tone.rgb, vec3(.2126, .7152, .0722)), level = mix(1.0 - light, light, uOnDark);
  float index = floor(clamp(level * 1.15, 0.0, 1.0) * (${ASCII_RAMP} - 1.0) + .5);
  float glyph = smoothstep(.08, .55, texture2D(uGlyphs, vec2((index + clamp(local.x, .04, .96)) / ${ASCII_ALL}, local.y)).a);
  // Over his photograph itself, sharp and as it is, so the face reads at a glance; the characters a fine texture in it,
  // a little darker (lighter on a dark coin) than the picture where they stand.
  vec4 here = texture2D(uPhoto, uv);
  vec3 type = mix(here.rgb * .62, min(here.rgb * 1.25 + .06, vec3(1.0)), uOnDark);
  return vec4(mix(here.rgb, type, glyph * .55), here.a);
}
vec2 jitter(vec2 v) { return v + (vec2(hash(v), hash(v + 17.3)) - .5) * .55; }
vec3 bary(vec2 p, vec2 a, vec2 b, vec2 c) {
  vec2 v0 = b - a, v1 = c - a, v2 = p - a;
  float d = v0.x * v1.y - v1.x * v0.y;
  float y = (v2.x * v1.y - v1.x * v2.y) / d, z = (v0.x * v2.y - v2.x * v0.y) / d;
  return vec3(1.0 - y - z, y, z);
}
vec4 artist(vec2 uv) {
  float n = uCells * 1.7;
  vec2 g = uv * n, c = floor(g);
  vec2 p00 = jitter(c), p10 = jitter(c + vec2(1.0, 0.0)), p01 = jitter(c + vec2(0.0, 1.0)), p11 = jitter(c + vec2(1.0, 1.0));
  // Which of the cell's two triangles (split corner to corner) this is in, and how near its edges.
  vec3 b1 = bary(g, p00, p10, p11), b2 = bary(g, p00, p11, p01);
  bool first = min(b1.x, min(b1.y, b1.z)) >= min(b2.x, min(b2.y, b2.z));
  vec3 b = first ? b1 : b2;
  vec2 mid = (first ? (p00 + p10 + p11) : (p00 + p11 + p01)) / 3.0 / n;
  vec4 tone = texture2D(uPhoto, mid, .5);
  float shade = 1.0 + (hash(c + (first ? .3 : .7)) - .5) * .1;
  float wire = 1.0 - smoothstep(0.0, .045, min(b.x, min(b.y, b.z)));
  // The facets over the photograph, so his features stay sharp through them: modelled, and still him.
  vec4 here = texture2D(uPhoto, uv);
  vec3 facet = tone.rgb * shade * (1.0 - wire * .14);
  return vec4(mix(here.rgb, facet, .55), smoothstep(.35, .65, here.a));
}
/**
 * With PORTRAIT_PLAIN: his photograph, him as he is, and the wall behind him in the site's own colours, whichever
 * scheme is on (uSubject: where he is; the wall's slats kept, from its own light and dark, laid between the two
 * tones paint sets: uWallDeep in their shadows, uWallLit on their faces).
 */
vec4 photograph(vec2 uv) {
  vec4 photo = texture2D(uPhoto, uv);
  float him = texture2D(uSubject, uv).r;
  float light = dot(photo.rgb, vec3(.2126, .7152, .0722));
  vec3 wall = mix(uWallDeep, uWallLit, smoothstep(.18, .72, light));
  return vec4(mix(wall, photo.rgb, him), photo.a);
}
vec4 portrait(vec2 uv) {
  // (His photograph, on both sides, or set in code and in polygons: coinMarks PORTRAIT_PLAIN.)
  ${PORTRAIT_PLAIN ? 'return photograph(uv);' : 'return uMode < 1.5 ? engineer(uv) : artist(uv);'}
}
/**
 * The tool's mark. One changed in view (paintFace: off the rope) is printed on: a ring of light runs out from the
 * middle to the rim (uWipe 0 → 1), the new mark inside it and the old outside, so the change is seen, not a swap.
 */
vec4 printed() {
  vec4 now = texture2D(uMask, vUv);
  if (uWipe >= 1.0) return now;
  vec4 before = texture2D(uMaskOld, vUv);
  float r = length(vUv - .5) * 2.0, front = uWipe * 1.08;
  vec4 mark = mix(before, now, 1.0 - smoothstep(front - .02, front, r));
  float ring = (1.0 - smoothstep(0.0, .03, abs(r - front))) * (1.0 - uWipe);
  return vec4(mix(mark.rgb, uAsciiHot, ring), max(mark.a, ring));
}
/** Smooth noise, 0 → 1, for stirring the marks as they melt. */
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
/**
 * One mark melting into another (uMode 3: the about's five years, uMorph 0 → 1). Each mark's shape is how far a
 * point is from its edge (coinMarks morphField: a half at the edge); the two are mixed and cut at a half, so the one
 * shape flows into the other. The change runs out from the middle of the face, the rim last; and while a point is
 * changing, it is liquid: its shape stirred by two drifting noises and a fine ripple running out, smeared a little
 * sideways with them. Each point takes one mark's colours or the other's (wholly the first's at the start and the
 * second's at the end, and between, whichever it is deeper in), with a fine seam of light where they meet; round the
 * moving shape, its outline echoes out over the face in fine rings of its colours, as ink rings out in water; and a
 * front of light runs out across the whole face with the change, as if the coin were being struck again.
 */
vec4 morphed() {
  float r = length(vUv - .5) * 2.0;
  float t = smoothstep(0.0, 1.0, clamp(uMorph * 1.3 - r * .3, 0.0, 1.0)), live = sin(3.14159265 * t);
  vec2 drift = vec2(uTime * .33, -uTime * .27);
  vec2 warp = vec2(vnoise(vUv * 5.0 + drift + 3.1), vnoise(vUv * 5.0 - drift + 7.7)) - .5;
  vec2 uv = vUv + warp * .035 * live;
  vec4 from = texture2D(uMorphA, uv), to = texture2D(uMorphB, uv);
  float stir = (vnoise(vUv * 7.0 + drift) - .5) * .9 + (vnoise(vUv * 15.0 - drift * 1.6) - .5) * .45;
  float ripple = sin(r * 34.0 - uTime * 6.0 - uMorph * 20.0);
  float edge = mix(from.a, to.a, t) + (stir * .055 + ripple * .01) * live;
  float soft = fwidth(edge) * .8 + 1e-4, shape = smoothstep(.5 - soft, .5 + soft, edge);
  float own = t - .5 + ((to.a - from.a) * 1.2 + stir * .06) * live, swap = fwidth(own) + 1e-4;
  vec3 colour = mix(from.rgb, to.rgb, smoothstep(-swap, swap, own));
  float seam = (1.0 - smoothstep(swap, swap * 2.5, abs(own))) * live;
  colour = mix(colour, uAsciiHot, seam * .8);
  // The echoes: a ring at every step out from the edge, moving out with the clock, fading with the distance.
  float beyond = .5 - edge, ring = beyond / .038 - uTime * 1.2, gap = abs(fract(ring + .5) - .5), fine = fwidth(ring) + 1e-4;
  float echo = (1.0 - smoothstep(fine * .9, fine * 2.4, gap)) * smoothstep(0.0, .02, beyond) * (1.0 - smoothstep(.03, .16, beyond)) * live;
  vec3 echoColour = mix(from.rgb, to.rgb, t);
  float reach = (uMorph * 1.3 - .5) / .3, front = (1.0 - smoothstep(0.0, .02, abs(r - reach))) * sin(3.14159265 * uMorph) * .35 * step(r, .985);
  vec3 lit = mix(uAsciiHot, echoColour, echo / max(echo + front, 1e-4));
  return vec4(mix(lit, colour, shape), max(shape, max(echo * .85, front)));
}
void main() {
  vec3 color = shadeSurface(vView, normalize(vNormal));
  vec4 mark = uMode > 2.5 ? morphed() : uMode > .5 ? portrait(vUv) : printed();
  vec3 face = mix(color, mark.rgb, mark.a * uMarkOpacity);
  gl_FragColor = vec4(face, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const smoothStep = t => t * t * (3 - 2 * t);
const smootherStep = t => t ** 3 * (t * (t * 6 - 15) + 10);

class DotStage {
  constructor() {
    this.work = null;
    this.hero = null;
    this.heroRest = false;
    this.engaged = false;
    this.dot = { x: 0, y: 0, z: 0, r: 12 };
    /** Where the coin is on its way: 0 on the letter, 1 the work in view, 2 settled; and the scroll's own way (gateK). */
    this.k = 0;
    this.kRaw = 0;
    this.phase = 'hero';
    this.revealed = false;
    /** The project on show (set by components/work); -1 for none: the coin shows the skills. */
    this.active = -1;
    /** The lamp's turn, in items (Book itemAt: project i on show at page i + 1), and the window's clip for it. */
    this.leaf = { at: 1, velocity: 0 };
    /** The way out blended in (0 → 1) as the reader scrolls back up (Book openAngles). */
    this.exit = 0;
    this.kWas = 0;
    /** 'rest', 'spin' (turning on by itself), 'drag' (in the reader's hand) or 'spring' (landing). */
    this.leafMode = 'rest';
    /** Whether the book may turn on by itself (components/work: in view, and nobody reading or holding it), and the step it is on. */
    this.autoplay = false;
    this.spin = null;
    /** The shut book in the reader's hand: its turn and tip, how fast they are changing, and whether it is held. */
    this.hold = { yaw: HOLD.rest.yaw, tip: HOLD.rest.tip, vYaw: 0, vTip: 0, held: false, facing: true };
    this.holding = false;
    /** The lamp lit up under the pointer (Book update), 0 → 1. */
    this.lit = { amount: 0 };
    this.lens = new THREE.Vector3();
    /** Where the coin rests in the work, eased to the project on show's tools line. */
    this.sealAt = null;
    this.flip = { angle: 0 };
    /** The coin's tour of the tools on the rope (ropeTour.js), and the spring of its lean (balance). */
    this.tour = null;
    this.balanceLean = { a: 0, v: 0 };
    /** Off the rope: where it stood on it and the tool it showed (leaveRope), to go back to; null once it is on the book again. */
    this.seat = null;
    /** The coin in the work: the tool it shows, and the turn to the next. */
    this.seal = { shown: null, project: -1, index: 0, hold: 0, turns: 0, progress: 0, flip: null };
    /**
     * The coin on the tightrope: how far along it it stands (0 → 1 from its left post) and how fast it is going,
     * how far the rope gives under it (px) and how fast, and how far the rope sags by itself (RopeScrollbar and
     * components/work read it: the rope and the tags hanging from it sag together).
     */
    this.walk = { c: .5, v: 0, dip: 0, dipV: 0, droop: TIGHTROPE.droop, loose: 0, n: 0 };
    this.masks = new Map();
    this.lastScroll = -1;
    this.renderUntil = 0;
    this.tick = this.tick.bind(this);
    this.handleResize = this.handleResize.bind(this);
    this.handlePointer = this.handlePointer.bind(this);
    /** Where the reader's pointer is on the screen (px): the light the book's covers and stickers catch. */
    this.pointer = { x: window.innerWidth * .7, y: window.innerHeight * .25 };
    /** The reader's hand on the screen just now, for the ring's inscription: `{ x, y, finger }` (px); null, none. */
    this.hand = null;
    this.handleHand = this.handleHand.bind(this);
    /**
     * The about (components/about), once measured; how far its screen has come up (0 → 1); and the coin there:
     * whether it is, where it stood on the rope when it jumped, what it was showing, and its lean toward the pointer.
     */
    this.about = null;
    this.aboutEnter = 0;
    this.aboutOn = false;
    this.aboutFrom = null;
    /** The hop (stepHop): 'rope' (on it), 'up' (to the card), 'card' (on it), 'down' (back to the rope), how far through it is, and where it is `heading` ('card' or 'rope'). */
    this.hop = { phase: 'rope', t: 0, start: null };
    /** How far the ring of reviews round the coin is open (0 → 1, by the clock: it opens once the coin is on the card). */
    this.ringOpen = 0;
    /** How long the coin has been down on the card (s: CARD_TURN), and how far it was turned as it began to hop back up to the rope. */
    this.cardClock = 0;
    this.backFrom = null;
    /** The reader's hand on the coin on the card: its turn and spin, whether held, the pointer over it, a tap's ring. */
    this.coinHand = { angle: 0, spin: 0, held: false, over: false, from: 0, target: null, rest: 0 };
    /** The coin rolling to the five years: its lean into the scroll (a spring, rad), and the scroll it last saw (screens). */
    this.rollJig = { a: 0, v: 0, q: null };
    /** How far it is turned toward the pointer (-1 → 1 across, down), followed smoothly. */
    this.aboutLook = { x: 0, y: 0 };
  }

  get mounted() { return Boolean(this.renderer); }

  /** Put up in parts (lib/turns): a generator, yielding between them. Returns whether there is a stage. */
  *mounting(canvas) {
    if (this.renderer) return true;
    try {
      // (The stencil: which sticker of a pile a pixel belongs to, journal/Stickers.)
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, stencil: true });
      perf.renderer('stage', this.renderer);
    } catch {
      return false;
    }
    // (Until it is all there, what the page measures is only kept: taken up at the end.)
    this.building = true;
    this.palette = brandPalette();
    this.renderer.setPixelRatio(DPR());
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.autoClear = false;
    this.coinScene = new THREE.Scene();
    this.workScene = new THREE.Scene();
    // Over everything: the rope as the scrollbar.
    this.uiScene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 1, 6000);
    this.solid = createSolidMaterial(this.palette);
    this.puzzle = new Puzzle();
    this.puzzle.paint(this.palette);
    yield;
    this.makeCoin();
    yield;
    this.band = new Band(this.coinScene);
    this.band.paint(this.palette);
    yield;
    this.medal = new Medal(this.coinScene);
    this.medal.paint(this.palette);
    yield;
    this.makeRow();
    this.warm(this.coinScene, this.coin);
    afterLoader(() => this.warm(this.coinScene, this.band?.group), 'ring shaders');
    yield;
    // The book, its covers plain.
    // The book: its covers the journal (written on, with stickers to peel), drawn again once its fonts and pictures are in.
    const onChange = () => { this.renderUntil = performance.now() + 100; };
    const onPicture = () => { onChange(); this.uploadAhead(); };
    this.book = new Book(this.palette, { colours: coverColours(), art: makeJournalCovers(onPicture), stickers: options => new Stickers({ ...options, list: JOURNAL.stickers, onPicture }), onChange });
    this.workScene.add(this.book.group);
    yield;
    this.ropebar = new RopeScrollbar(this);
    this.stopScheme = onSchemeChange(() => {
      this.palette = brandPalette();
      this.paint();
    });
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('quality', this.handleResize);
    // Back to the page: drawn again, for a phone that let go of the picture meanwhile (at rest nothing else would: renderIfChanged).
    this.handleReturn = () => { if (!document.hidden) this.renderUntil = performance.now() + 200; };
    document.addEventListener('visibilitychange', this.handleReturn);
    window.addEventListener('pageshow', this.handleReturn);
    window.addEventListener('pointermove', this.handlePointer, { passive: true });
    HAND_EVENTS.forEach(type => document.addEventListener(type, this.handleHand, { passive: true }));
    // The page's parallax: drawn again on each step of it (the camera is aimed as it is drawn: aimCamera).
    this.stopParallax = onParallax(() => { this.renderUntil = Math.max(this.renderUntil ?? 0, performance.now() + 34); });
    // A context the browser took away and gave back: lay the canvas out again and draw it (contextRecovery.js).
    this.stopRecovery = recoverContext(this.renderer, () => {
      if (!this.renderer) return;
      this.viewW = null;
      this.lensKey = null;
      this.handleResize();
      this.renderUntil = performance.now() + 200;
    });
    this.handleResize();
    this.building = false;
    if (this.work) this.setWork(this.work);
    if (this.about) this.setAbout(this.about);
    if (this.contact) this.setContact(this.contact);
    gsap.ticker.add(this.tick);
    return true;
  }

  unmount() {
    if (!this.renderer) return;
    // (Taken down before it was all up: only its canvas is anyone else's.)
    if (this.building) { this.building = false; this.renderer.dispose(); this.renderer = null; return; }
    gsap.ticker.remove(this.tick);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('quality', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleReturn);
    window.removeEventListener('pageshow', this.handleReturn);
    window.removeEventListener('pointermove', this.handlePointer);
    HAND_EVENTS.forEach(type => document.removeEventListener(type, this.handleHand));
    this.stopParallax?.();
    this.stopRecovery?.();
    this.stopScheme();
    this.masks.forEach(mask => mask.dispose());
    this.coinLens?.dispose();
    this.coinLens = null;
    this.masks.clear();
    this.coin.traverse(object => { object.geometry?.dispose(); });
    this.faces.forEach(face => face.material.dispose());
    this.asciiTextures?.forEach(texture => texture.dispose());
    this.band?.dispose();
    this.medal?.dispose();
    this.puzzle?.dispose();
    this.puzzle = null;
    this.row?.coins.forEach(coin => coin.faces.forEach(face => face.material.dispose()));
    this.row = null;
    this.solid.dispose();
    this.book.dispose();
    this.book = null;
    this.blank?.dispose();
    this.blank = null;
    this.ropebar.dispose();
    this.ring?.dispose();
    this.echoes = null;
    this.echoScene = null;
    this.echoesOut = 0;
    this.ring = null;
    this.ropebar = null;
    this.renderer.dispose();
    this.renderer = null;
    if (this.engaged) this.hero?.setDotHidden(false);
    this.engaged = false;
  }

  /** The hero scene whose dot this stage borrows. */
  attachHero(scene) {
    this.hero = scene;
    this.heroRest = false;
    if (this.coin) this.fitCoin(scene);
  }

  /** Fetch the book's pictures; each is drawn, and sent to the GPU, as it comes. */
  loadBook() {
    this.book?.load(() => { this.renderUntil = performance.now() + 100; this.uploadAhead(); });
  }

  /** Something on the book, or a mark on the coin, has been drawn: sent to the GPU before it is on screen (gpuWork uploadGently). */
  uploadAhead() {
    if (this.uploadDue) return;
    this.uploadDue = true;
    // (Once for all that are drawn by then.)
    afterLoader(() => {
      this.uploadDue = false;
      if (this.renderer) uploadGently(this.renderer, this.book?.group, [...(this.book?.textures ?? []), ...this.masks.values()]);
    }, 'pictures drawn', true);
  }

  /** The wordmark's entrance has finished; the dot is on its stem and may leave. */
  heroAtRest() {
    this.heroRest = true;
    // The opening is over: the work held back for it may start (gpuWork.afterLoader).
    siteSettled();
    this.loadBook();
  }

  /**
   * The journey, measured by components/journey:
   * `{ top, height, vh, seal?: { x, y }, projects, onPhase, onReveal, onTransition }`
   * — `top` and `height` in page px; `seal` (optional) is where the coin rests
   * in the work, in screen px while the scene is pinned; without one it stays
   * where it was, on the i.
   */
  setWork(work) {
    this.work = work;
    // The work's links (the clock's "Work") land where its book stands shut in the middle, not at the top of its
    // section, which lies over the hero (workLanding).
    setSectionLanding('work', work ? () => this.workLanding() : null);
    this.transitionKey = null;
    if (!this.renderer || this.building) return;
    COIN_SKILLS.forEach(skill => this.maskFor(skill));
    work.projects.forEach((project, i) => this.projectTools(i).forEach(tool => this.maskFor(tool)));
    this.book.setProjects(work.projects);
    if (this.heroRest) this.loadBook();
    const room = work.stage;
    // Its drawing code is compiled once, while nothing moves.
    // (Not before the loader has gone: the book is not on the first screen, and compiling it would stall the loader.)
    if (!this.bookWarm) { this.bookWarm = true; afterLoader(() => this.warm(this.workScene, this.book?.group), 'book shaders', true); }
    this.renderUntil = performance.now() + 200;
  }

  /**
   * The about, measured by components/about:
   * `{ top, height, vh, card, line, piece, stops, faces, onTransition }` — `top` and `height` in page px; `card` and
   * `piece` the coin's places there (on the card, and where it leaves for the process), and `line` its place through the
   * five years (the wheel), all `{ x, y, r }` in px on the about's pinned screen; `stops` how many stops the five
   * years have and `faces` the tool of each.
   */
  setAbout(about) {
    this.about = about;
    setSectionLanding('about', about ? () => this.about?.top ?? null : null);
    this.aboutKey = null;
    if (!this.renderer || this.building || !about) return;
    // What is engraved round the ring the coin becomes, after the process (stepBand).
    if (about.more && this.band && this.band.lines !== about.more.engraving) this.band.engrave(about.more.engraving);
    // The ring of glass round it on the card (on every screen).
    if (about.ring && !this.ring) {
      this.ring = new ReviewRing(this.coinScene, about.ring);
      this.ring.onResize = () => this.about?.onRingResize?.();
      this.ring.paint(this.palette);
      this.ring.setView(this.viewW ?? window.innerWidth, this.viewH ?? window.innerHeight);
      this.ring.room = this.ringRoom;
    }
    // Its faces drawn now, while nothing moves (the portrait's engraving takes a moment).
    [MONOGRAM, ...about.faces].forEach(face => this.maskFor(face));
    // (And the five years' marks as shapes to melt, one at a time, a little after: each is a moment's work.)
    about.faces.forEach((face, i) => setTimeout(() => this.morphFor(face), 400 + i * 120));
    this.renderUntil = performance.now() + 100;
  }

  /**
   * The project on show, from components/work: the coin turns to its tools and
   * the book brings its page round, always the way it was asked: 'next' and
   * 'prev' turn forward and back (from the last page forward on to the first
   * goes past the covers, never back through the book); 'jump' the shorter way.
   */
  setActive(index, how = 'jump') {
    if (index === this.active) return;
    const M = ringSize(this.work?.projects.length ?? 1);
    const from = this.leafMode === 'spin' && this.spin ? this.spin.to : this.leafTarget ?? Math.round(this.leaf.at);
    const ahead = mod(index + 1 - from, M), behind = mod(from - (index + 1), M);
    const step = how === 'next' ? ahead : how === 'prev' ? -behind : ahead <= behind ? ahead : -behind;
    this.active = index;
    this.leafTarget = from + step;
    this.spin = null;
    if (reducedMotion) {
      Object.assign(this.leaf, { at: this.leafTarget, velocity: 0 });
      this.leafMode = 'rest';
    } else {
      // By hand (a key, a button): the spring, from wherever it is and however fast it is going.
      this.leafMode = 'spring';
    }
    this.renderUntil = performance.now() + 100;
  }

  /** components/work: whether the book may turn on by itself. */
  setAutoplay(on) {
    this.autoplay = Boolean(on) && !reducedMotion;
    this.renderUntil = performance.now() + 100;
  }

  /**
   * The next place after position `from` that shows a page, how long the turn there takes, and when in it the
   * page on show changes (`change`, s: as the book comes half a place from it).
   */
  nextStep(from) {
    const count = this.work?.projects.length ?? 1;
    const to = itemAt(from + 1, count).cover ? from + 2 : from + 1;
    const duration = SPIN.turn * (to - from > 1 ? SPIN.covers : 1);
    let lo = 0, hi = 1;
    for (let i = 0; i < 24; i++) { const x = (lo + hi) / 2; if (spinEase(x) < 1 - .5 / (to - from)) lo = x; else hi = x; }
    return { from, to, clock: 0, duration, change: duration * hi };
  }

  /**
   * Whether the book, turning by itself, may turn on from the page it rests on: once the coin has been along all
   * of the project's tools (the tour, ropeTour.js), so a project with many is on show as long as they take; with no
   * coin on the rope, after SPIN.dwell.
   */
  turnDue(dt) {
    if (this.tour) { this.rested = 0; return this.tour.done; }
    this.rested = (this.rested ?? 0) + dt;
    return this.rested >= SPIN.dwell;
  }

  /**
   * What the coin's tour is asked for (ropeTour stepTour): the project on show, or the one the book is turning to
   * by itself, with its tools. The coin goes to that one once the page is about to change: tossed so that it is at
   * the top of its toss as the tags change under it.
   */
  tourWant() {
    let project = this.active, ready = true;
    if (this.leafMode === 'spin' && this.spin) {
      const item = itemAt(this.spin.to, this.work.projects.length);
      if (!item.cover) {
        project = item.project;
        ready = project === this.active || this.spin.clock >= this.spin.change - HIGH_TIME / 2 - TOSS.crouch;
      }
    }
    // (`stay`: the jump into the about is waiting for it, or soon will be, so it is not tossed on: hopDue.)
    return { project, tools: this.projectTools(project), ready, auto: this.autoplay, stay: Boolean(this.hop.want) || (TOUCH ? this.aboutEnter > 0 : this.nearAbout()) };
  }

  /* ----- the book in the hand ------------------------------------- */

  /** A page's height on screen: how far the hand moves to turn the book by one project. */
  get leafSpan() {
    return this.book.width / PAGE_ASPECT * 1.15;
  }

  /** The reader takes hold of the book: it stops where it is and follows the hand. */
  dragStart() {
    if (this.canHold()) {
      // The shut book: picked up where it is.
      this.holding = true;
      Object.assign(this.hold, { held: true, vYaw: 0, vTip: 0 });
      this.renderUntil = performance.now() + 100;
      return;
    }
    if (reducedMotion) return;
    this.spin = null;
    this.leafMode = 'drag';
    this.leaf.velocity = 0;
    this.renderUntil = performance.now() + 100;
  }

  /** The hand has moved `px` (down, or on a touch screen across, turns the pages toward the reader). */
  dragMove(px, dx = 0, dy = 0) {
    if (this.holding) {
      const hold = this.hold;
      hold.square = null;
      hold.yaw += dx * HOLD.perPx;
      hold.tip = clamp(hold.tip + dy * HOLD.tipPerPx, -HOLD.tip, HOLD.tip);
      this.renderUntil = performance.now() + 100;
      return;
    }
    if (this.leafMode !== 'drag') return;
    this.leaf.at += px / this.leafSpan;
    this.renderUntil = performance.now() + 100;
  }

  /**
   * The reader lets go, the hand moving at `pxPerSecond`: it carries on,
   * slowing, and lands on the project it would have stopped nearest.
   */
  dragEnd(pxPerSecond, vx = 0, vy = 0) {
    if (this.holding) {
      // Let go: momentum decays without snapping away from the chosen view.
      this.holding = false;
      Object.assign(this.hold, {
        held: false,
        vYaw: clamp(vx * HOLD.perPx, -HOLD.fastest, HOLD.fastest),
        vTip: clamp(vy * HOLD.tipPerPx * .5, -4, 4),
      });
      this.renderUntil = performance.now() + 100;
      return;
    }
    if (this.leafMode !== 'drag') return;
    const velocity = pxPerSecond / this.leafSpan;
    this.leaf.velocity = velocity;
    // It lands on a page; never on the covers: on to the next page the way it was going.
    const count = this.work?.projects.length ?? 1;
    let target = landing(this.leaf.at, velocity);
    if (itemAt(target, count).cover) target += Math.sign(velocity) || (this.leaf.at >= target ? 1 : -1);
    this.leafTarget = target;
    this.leafMode = 'spring';
    const index = itemAt(target, count).project;
    if (index !== this.active) {
      this.active = index;
      this.onActive?.(index);
    }
    this.renderUntil = performance.now() + 100;
  }

  /**
   * The coin on the book, for this frame (the pose's stick and lift):
   *
   *   stick  from the middle of the screen onto its place on the cover as the
   *          book flies up, turning over as it goes to lie flat on it,
   *          monogram up, and taking the place's size;
   *   lie    flat on the cover, riding the book (out of sight when the cover
   *          turns away);
   *   lift   flicked off the cover (where the cover was when the book began
   *          to open), in an arc, flipping (LIFT.flips), to land face on in
   *          its seat among the tools.
   *
   * All of it is a function of the scroll, so it stops where the reader
   * stops, and plays backwards.
   */
  placeOnBook(dot, scroll) {
    this.coinSeated = false;
    const P = this.coverPose, pose = this.pose, coin = this.coin;
    const q = this._qc ??= new THREE.Quaternion(), qa = this._qa ??= new THREE.Quaternion(), qb = this._qb ??= new THREE.Quaternion();
    const v = this._vc ??= new THREE.Vector3(), axis = this._ac ??= new THREE.Vector3();
    const right = this._right ??= new THREE.Vector3(), basis = this._basis ??= new THREE.Matrix4();
    const flip = this._flipY ??= new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
    const faceZ = this.faces[0].position.z;
    // Lying flat on the cover, monogram up, the sticker's way up (its back face, the monogram, toward the cover's outside).
    const flat = (cover, out) => {
      right.crossVectors(cover.up, cover.normal).normalize();
      basis.makeBasis(right, cover.up, cover.normal);
      return out.setFromRotationMatrix(basis).multiply(flip);
    };
    // Lying on the cover: its pose, and its middle (its face just off the board).
    // On a sticker already over its seat it comes down on the sticker, a hair higher (Stickers coinOnTop). A sticker
    // pulled from under it makes it tremble; torn free, the coin jolts and rocks back into its seat.
    const stickers = this.book.stickers;
    // (On the sticker itself, as high as it lies, and a hair: Stickers seatLayer.)
    const onSticker = stickers?.coinOnTop ? this.book.length * (stickers.seatLayer() + .0008) : 0;
    const since = stickers ? (performance.now() - stickers.coinJolt) / 1000 : Infinity;
    // Breaking out: up off the cover, turning over once, and down into its seat again.
    const popping = !reducedMotion && this.escape?.free && since < ESCAPE.popTime;
    const popT = popping ? since / ESCAPE.popTime : 1;
    const popUp = popping ? ESCAPE.pop * Math.sin(Math.PI * popT) : 0;
    const popTurn = popping ? Math.PI * 2 * (popT * popT * (3 - 2 * popT)) : 0;
    // The landing after a pop (or a sticker torn from under it): it rocks to rest.
    const landed = popping ? -1 : since - (this.escape?.free ? ESCAPE.popTime : 0);
    const jolt = reducedMotion || landed < 0 || landed > 1.2 ? 0 : .22 * Math.exp(-landed * 5) * Math.sin(landed * 26);
    const tremble = reducedMotion || !stickers ? 0 : stickers.coinStrain * .035 * Math.sin(performance.now() * .09);
    // Trapped under the stickers, it fights them: sliding about in its seat, harder and harder (the stickers' bump
    // goes with it: coinSlide). It does not rock while they are over it: its edge would come up through them.
    const slide = this.coinSlide();
    const lying = (cover, outQ, outP) => {
      flat(cover, outQ);
      const rock = jolt + tremble;
      // Rocking about the line across it, its edge lifting and dropping.
      if (rock) outQ.premultiply(qa.setFromAxisAngle(cover.up, rock));
      if (popTurn) outQ.premultiply(qa.setFromAxisAngle(cover.up, popTurn));
      outP.copy(cover.centre).addScaledVector(cover.normal, cover.r * (faceZ + Math.abs(rock) * .5 + popUp) + onSticker);
      if (slide) outP.addScaledVector(cover.up, cover.r * slide);
    };
    const arc = (from, to, t, height, out) => out.lerpVectors(from, to, t).add(this._up.set(0, height * 4 * t * (1 - t), 0));
    this._up ??= new THREE.Vector3();
    const start = this._startP ??= new THREE.Vector3(), end = this._endP ??= new THREE.Vector3(), endQ = this._endQ ??= new THREE.Quaternion();
    // Where the cover is while the book is still shut, kept for the flick off it once the book starts to open
    // (the cover moves as it does). Arrived straight past that, the cover as it is now.
    const kept = this._keptCover ??= { centre: new THREE.Vector3(), normal: new THREE.Vector3(), up: new THREE.Vector3(), r: 1, set: false };
    // (Trapped under the stickers, it is still on the cover as it turns: kept until it breaks out.)
    if (this.k < OPEN.at || (this.openDrawn ?? 0) < .02 || !kept.set || (this.escape?.trapped && !this.escape.free)) {
      kept.centre.copy(P.centre); kept.normal.copy(P.normal); kept.up.copy(P.up); kept.r = P.r; kept.set = true;
    }
    if (pose.stick < 1) {
      // Sticking: from the middle of the screen, face on, onto its place on the cover (which is still flying
      // up, so the coin meets it rather than jumping to it), turning over to lie on it monogram up.
      const e = smootherStep(pose.stick);
      lying(P, endQ, end);
      start.set(dot.x, -dot.y, 0);
      coin.position.lerpVectors(start, end, e);
      coin.quaternion.identity().slerp(endQ, reducedMotion ? 1 : e);
      coin.scale.setScalar(dot.r + (P.r - dot.r) * e);
      coin.visible = true;
      return;
    }
    const liftNow = this.liftNow();
    if (liftNow <= 0) {
      // Lying on the cover, riding the book.
      lying(P, coin.quaternion, coin.position);
      // Bursting out it comes up toward the reader, bigger at the top of its jump.
      coin.scale.setScalar(P.r * (1 + ESCAPE.grow * popUp / ESCAPE.pop));
      // Seen however the book is turned, edge on too: drawn against the book's depth (render), so the book itself
      // hides it only where the book is really in front of it.
      coin.visible = true;
      this.coinSeated = true;
      return;
    }
    // The flick: off the cover (where it was when the book began to open), flipping, to its seat, face on.
    const t = liftNow, e = smootherStep(t);
    // Onto the rope, right where it will stand on it (with no rope, its seat among the tools).
    const seat = this.work.rope ? this.ropeSeat() : this.work.tools?.[0] ?? { x: dot.x, y: dot.y, r: dot.r };
    flat(kept, q);
    start.copy(kept.centre).addScaledVector(kept.normal, faceZ * kept.r);
    end.set(seat.x, -(seat.y + this.pinOffset(scroll)), 0);
    arc(start, end, t, reducedMotion ? 0 : LIFT.height, coin.position);
    axis.subVectors(end, start).cross(v.set(0, 0, 1)).normalize();
    q.slerp(qb.identity(), e);
    qa.setFromAxisAngle(axis, reducedMotion ? 0 : Math.PI * 2 * LIFT.flips * e);
    coin.quaternion.copy(q.premultiply(qa));
    coin.scale.setScalar(kept.r + (seat.r - kept.r) * e);
    coin.visible = true;
  }

  /** How far the coin trapped under the stickers has slid in its seat as it fights them (of its radius, along the cover's up). */
  coinSlide() {
    const fight = reducedMotion ? 0 : this.struggle ?? 0;
    return fight * ESCAPE.slide * Math.sin(performance.now() * .083);
  }

  /** How far the coin has been flicked off the cover: the pose's lift (the way, gated by the book: gateK). */
  liftNow() {
    return this.pose.lift;
  }

  /**
   * Whether the shut book has a reason to stay shut past where it would open:
   * the coin trapped under the stickers fighting its way out, the stickers
   * flying home and the reader given a moment to see them land (ESCAPE
   * settle), or the book left turned away, turning back to face the reader.
   * (On the very frame the scroll reaches the book, before the escape has
   * begun, the stickers over the coin are asked directly, so it never starts
   * to open first.)
   */
  holdingShut() {
    if (this.kRaw <= OPEN.at) return false;
    const escape = this.escape;
    if (escape ? escape.trapped && !escape.done : this.k <= OPEN.at + 1e-6 && this.pose?.onBook && this.book?.stickers?.coinTrapped()) return true;
    return (this.openDrawn ?? 0) < .02 && !this.bookFacing();
  }

  /**
   * The way (k) the book and everything after it follow, from the scroll's
   * (kRaw). Up to the shut book they are the same. While it is held shut
   * (holdingShut) it stays at the book, however far the reader scrolls. Once
   * free, it does not jump on to where the scroll has got to: it opens only as
   * the reader scrolls on, over whatever scroll is left (or, with none left,
   * by itself after a breath, GATE). Scrolled back up a little meanwhile, it
   * waits there, shut, for them to come on again.
   */
  gateK(kRaw, dt) {
    // Opening by itself, having waited: by the clock (stepWait), finer than the page's whole pixels.
    if (this.wait?.opening) { this.gate = this.unlock = null; return this.wait.k; }
    // The coin fighting its way out from under the stickers: the book stays where it is, shut, whichever way the
    // reader scrolls, until it is out and they are home (stepEscape).
    if (this.escape && !this.escape.done && !reducedMotion) { this.gate = { from: Math.max(OPEN.at, kRaw), wait: 0, auto: 0 }; return this.escape.at; }
    // Let go with the scroll gone back up past the book meanwhile: it eases back to where the scroll is (UNLOCK s).
    const unlock = this.unlock;
    if (unlock && kRaw < OPEN.at && !reducedMotion) {
      unlock.t += dt;
      const e = smootherStep(clamp(unlock.t / UNLOCK, 0, 1));
      if (e >= 1) this.unlock = null;
      this.gate = null;
      return unlock.from + (kRaw - unlock.from) * e;
    }
    this.unlock = null;
    if (kRaw <= OPEN.at || reducedMotion) { this.gate = null; return kRaw; }
    if (this.holdingShut()) { this.gate = { from: kRaw, wait: 0, auto: 0 }; return OPEN.at; }
    const gate = this.gate;
    if (!gate) return this.rushed(kRaw, dt);
    gate.from = Math.max(OPEN.at, Math.min(gate.from, kRaw));
    const room = K_END - gate.from;
    if (room > GATE.room) return this.rushed(Math.min(K_END, OPEN.at + (kRaw - gate.from) / room * (K_END - OPEN.at)), dt);
    gate.wait += dt;
    if (gate.wait < GATE.wait) return OPEN.at;
    gate.auto = Math.min(1, gate.auto + dt / GATE.open);
    return OPEN.at + smootherStep(gate.auto) * (K_END - OPEN.at);
  }

  /**
   * The way the scroll would have (k), or, scrolled on through the book's opening faster than it should open
   * (OPEN_PACE), where it is: from there it opens by itself at its own pace, the page with it (stepWait). A slow scroll
   * still opens it by hand. (Not for a link, the rope or a jump down the page, which only pass by.)
   */
  rushed(k, dt) {
    const from = this.k, moved = this.scrolled ?? 0;
    if (moved <= 0 || moved > this.work.vh / 2 || from < 1.5 || from >= OPEN.at + BOOK.open || this.aboutEnter > 0) return k;
    if (linking() || this.ropebar?.dragging || k - Math.max(OPEN.at, from) <= OPEN_PACE * Math.max(dt, 1 / 120)) return k;
    let t = 0;
    while (t < ONWARD.book && OPEN.at + onward(t) * (K_END - OPEN.at) < from) t += .002;
    this.wait = { down: true, opening: true, from: Math.min(OPEN.at, from), t, at: performance.now(), k: from };
    return from;
  }

  /**
   * The coin trapped under the stickers: the book shut, the coin in its seat on the cover under a sticker, and the
   * reader scrolling, down or up (a sticker let go over it does nothing until then). The book is held where it is
   * (gateK), whichever way the reader scrolls; the coin struggles (`struggle`, 0 → 1, read by placeOnBook, the book
   * shaking with it: shakeBook) for ESCAPE.struggle, then breaks out, the stickers thrown off it and back to where
   * they were first stuck, and it lands back in its seat; once they are home and have been seen to land
   * (ESCAPE.settle) it is over, the book goes where the scroll has taken it, and it is ready to happen again.
   */
  stepEscape() {
    const stickers = this.book?.stickers;
    if (!stickers) return;
    const now = performance.now();
    // Over: the book goes on to where the scroll has got to meanwhile, easing there (gateK `unlock`), not jumping.
    if (this.escape?.done) { this.escape = null; this.unlock = { from: this.k, t: 0 }; }
    if (!this.escape) {
      this.struggle = 0;
      stickers.heave = 0;
      // It only fights once the reader scrolls, either way, with it covered: a sticker let go over it just lies there
      // (and not while one is still in the hand).
      const shut = this.pose?.onBook && this.pose.stick >= .999 && (this.openDrawn ?? 0) < .02;
      if (!shut || stickers.drag || Math.abs(this.scrolled ?? 0) < .5 || !stickers.coinTrapped()) return;
      this.escape = { trapped: true, free: false, since: now, freeAt: 0, done: false, at: Math.min(OPEN.at, this.k) };
    }
    const escape = this.escape;
    if (escape.free && !escape.done && !stickers.flying && now - escape.freeAt > (ESCAPE.popTime + ESCAPE.settle) * 1000) escape.done = true;
    if (!escape.trapped || escape.free) { this.struggle = 0; return; }
    const held = (now - escape.since) / 1000 / ESCAPE.struggle;
    this.struggle = clamp(held, 0, 1);
    // The stickers heave over it, harder as it fights.
    stickers.heave = this.struggle ** 1.5;
    // Out: when it has fought long enough (however far the reader has scrolled: the book waits for it).
    if (held >= 1 || reducedMotion) {
      escape.free = true;
      escape.freeAt = now;
      this.struggle = 0;
      stickers.heave = 0;
      stickers.coinJolt = now;
      stickers.scatter();
    }
  }

  /**
   * The page waits at the shut book for as long as the book has to stay shut and the reader is scrolling on: the coin
   * breaking out from under the stickers (stepEscape), the book turning back to its front cover. The work is pinned
   * there, so nothing is seen to stop; left to run on, one swipe had the about on the screen while the coin was still
   * fighting, and the projects were never seen. Then the scroll that was on its way goes on by itself: the book eases
   * open, and the page comes to rest with the project in (ONWARD). Until the book is open the page is still kept, so
   * another swipe cannot throw it open; from there the page is carried on, and is the reader's again. Scrolling up, it
   * is only let go.
   */
  stepWait(scroll) {
    const wait = this.wait, moved = this.scrolled ?? 0;
    if (!wait) {
      if (reducedMotion || !moved || this.aboutEnter > 0 || linking() || this.ropebar?.dragging) return;
      const fighting = this.escape && !this.escape.done, turning = this.kRaw > OPEN.at && (this.openDrawn ?? 0) < .02 && !this.bookFacing();
      if (!fighting && !turning) return;
      // Where it was before this scroll took it, or at the shut book.
      this.wait = { top: Math.min(scroll - moved, this.workLanding()), down: moved > 0 };
      this.hold.facing = true;
      keepPage(this.wait.top);
      return;
    }
    // (A link has taken the page. Not yet kept: it has only just begun, rushed.)
    if (!pageKept() && (wait.kept ?? !wait.opening)) { this.wait = null; return; }
    if (!wait.opening && ((this.escape && !this.escape.done) || !this.bookFacing())) {
      // (Another swipe takes the book in the hand for a moment, and tips it: let go, it squares up again at once, not
      // after the while it is left as it was turned, HOLD.idle.)
      if (!this.hold.held) this.hold.facing = true;
      keepPage(wait.top);
      return;
    }
    if (!wait.down) { this.wait = null; keepPage(null); return; }
    const now = performance.now(), { top, vh } = this.work;
    const end = Math.round(top + (SCROLL.ROPE + SCROLL.ZOOM + SCROLL.HOLD + SCROLL.SHUT + SCROLL.RECEDE) * vh + SCROLL.START + 2);
    if (!wait.opening) Object.assign(wait, { opening: true, from: Math.min(OPEN.at, this.k), t: 0, at: now });
    wait.t = Math.min(ONWARD.book, wait.t + Math.min(now - wait.at, 50) / 1000 / ONWARD.time);
    wait.at = now;
    wait.kept = true;
    // (From wherever it stood shut, a little short of where it opens, up to there meanwhile.)
    const short = (OPEN.at - wait.from) * (1 - smoothStep(clamp(wait.t / .15, 0, 1)));
    wait.k = OPEN.at + onward(wait.t) * (K_END - OPEN.at) - short;
    // The page where `progress` has that k.
    const past = wait.k - OPEN.at, opens = end - 2 - (K_END - OPEN.at) * SCROLL.RECEDE * vh;
    keepPage(Math.round(opens + past * (past < 0 ? SCROLL.SHUT : SCROLL.RECEDE) * vh));
    if (wait.t < ONWARD.book) return;
    // Open: the rest of the way on the same curve, the page let go.
    this.wait = null;
    keepPage(null);
    const gone = onward(ONWARD.book), left = 1 - ONWARD.book;
    carry(end, ONWARD.time * left, t => (onward(ONWARD.book + t * left) - gone) / (1 - gone));
  }

  /** Whether the coin is on the rope in the copy: the rope there, and the coin landed on it. */
  balancing() {
    // (Not once it has begun to jump off the rope, nor once it is in the about. Until the jump goes it stays on the
    // rope, the about's screen coming up or not: a toss lands first, so it leaves from its tag: hopDue.)
    return Boolean(this.work?.rope && this.k >= 2 && this.tightrope > .5 && !this.pose.onBook && this.liftNow() >= 1 && this.hop.phase === 'rope');
  }

  /**
   * The tightrope across the copy on the pinned screen (px, without the pin):
   * its two ends (the posts) and the line it is tied along, risen with the copy
   * as that comes in (COPY_RISE), so the rope and the copy are never apart.
   * Null with no rope in the copy.
   */
  ropeLine() {
    const rope = this.ropeAt;
    if (!rope || !this.work?.rope) return null;
    const rise = reducedMotion ? 0 : (1 - (this.shown?.names ?? 1)) * COPY_RISE;
    return { x0: rope.x0, x1: rope.x1, y: rope.y + rise };
  }

  /**
   * The rope's lane, eased: when another project comes round and its copy is
   * laid out longer or shorter, the rope glides to its new place (the coin on
   * it riding it there) rather than jumping. Returns whether it is moving.
   */
  stepRopeLine(dt) {
    const rope = this.work?.rope;
    if (!rope) { this.ropeAt = null; return false; }
    const at = this.ropeAt ??= { ...rope };
    const keys = ['x0', 'x1', 'y'];
    if (reducedMotion || !this.engaged || this.tightrope <= 0) { keys.forEach(key => { at[key] = rope[key]; }); return false; }
    const ease = 1 - Math.exp(-dt * 9);
    let moving = false;
    for (const key of keys) {
      at[key] += (rope[key] - at[key]) * ease;
      if (Math.abs(rope[key] - at[key]) < .05) at[key] = rope[key]; else moving = true;
    }
    return moving;
  }

  /** How far the rope's lane has gone off the top of the screen, posts and tags and all (0 → 1), over its last stretch. */
  laneGone(scroll) {
    const line = this.ropeLine();
    if (!line) return 1;
    return smootherStep(clamp((LANE_OFF.from - line.y - this.pinOffset(scroll)) / LANE_OFF.over, 0, 1));
  }

  /** How far the rope hangs below its line at `s` along it (0 → 1, px): ropeDissolve's ROPE_SAG. */
  sagAt(s) {
    const { dip, droop } = this.walk, c = clamp(this.walk.c, .02, .98);
    const v = Math.min(s / c, (1 - s) / (1 - c));
    return dip * v * (1 + this.walk.loose * (1 - v)) + droop * 4 * s * (1 - s);
  }

  /** Where along the rope (0 → 1) the tag of the `i`th of `count` tools hangs: evenly, clear of the posts (Work.css .work__tool). */
  station(i, count) {
    return stationAt(i, count);
  }

  /** Where along the rope (0 → 1) the coin's place is while it is off it: where it last stood, or the first tool's tag. */
  seatAt() {
    return this.seat?.c ?? this.station(0, this.coinTools().length);
  }

  /** The coin standing on the rope at its place there, as it is now (px, without the pin): where it lands. */
  ropeSeat() {
    const line = this.ropeLine(), r = this.work.tools?.[0]?.r ?? this.dot.r;
    const s = this.seatAt();
    return { x: line.x0 + s * (line.x1 - line.x0), y: line.y + this.sagAt(s) - ROPE_HALF - r, r };
  }

  /**
   * Where the coin stands on the rope, or is coming down onto it (px on the pinned screen, and how far along the
   * rope): where the hop into the about leaves from.
   */
  ropeStand() {
    const line = this.ropeLine(), r = this.dot.r;
    const c = this.tour ? tourFooting(this.tour) : this.seatAt();
    return { x: line.x0 + c * (line.x1 - line.x0), y: line.y + this.sagAt(c) - ROPE_HALF - r, r, c };
  }

  /**
   * The coin on the rope, this frame, as its tour has it (ropeTour.js): standing on the rope where the rope is
   * under it, squatting to go, in the air over it turning end over end, flattened as it lands; or, staying on the
   * tool it shows, spun round its upright where it stands, or rolling along the rope on its edge. Standing it sways,
   * never still; it leans the way it is going, and a landing knocks it that way, to rock and catch itself (the
   * lean is a damped spring). The rope gives where the tour says (walk: RopeScrollbar and the tags follow it).
   */
  balance(dt, scroll) {
    const tour = this.tour, walk = this.walk, coin = this.coin;
    Object.assign(walk, { c: tour.rope.c, dip: tour.rope.dip, v: 0, dipV: 0, loose: 0 });
    const line = this.ropeLine(), span = line.x1 - line.x0, r = this.dot.r, spring = this.balanceLean;
    const time = performance.now() / 1000;
    const sway = tour.phase === 'air' ? 0 : (Math.sin(time * 1.7) * .6 + Math.sin(time * 3.1 + 1) * .4) * TIGHTROPE.sway;
    // (Leaning to the right is a turn clockwise: negative.)
    const want = reducedMotion ? 0 : sway - tour.lean * TIGHTROPE.lean;
    spring.v -= tour.kick * TIGHTROPE.kick;
    const steps = Math.max(1, Math.ceil(dt * 240)), h = dt / steps, [w, z] = TIGHTROPE.balance;
    for (let i = 0; i < steps; i++) {
      spring.v += (w * w * (want - spring.a) - 2 * z * w * spring.v) * h;
      spring.a += spring.v * h;
    }
    const lean = spring.a;
    // About the point it stands on: its foot on the rope (where the rope is, sagging under it), its middle over it.
    const footX = line.x0 + tour.c * span, footY = -(line.y + tour.sag - ROPE_HALF + this.pinOffset(scroll));
    coin.position.set(footX - Math.sin(lean) * r * tour.sy, footY + Math.cos(lean) * r * tour.sy + tour.h * r, coin.position.z);
    coin.scale.set(r * tour.sx, r * tour.sy, r);
    // Leaning (and rolling, on its edge); end over end (about the line across it, its top going away from the
    // reader first); and spun, round its upright.
    coin.quaternion.setFromAxisAngle(this._zAxis ??= new THREE.Vector3(0, 0, 1), lean + TAU * tour.roll)
      .multiply((this._tumble ??= new THREE.Quaternion()).setFromAxisAngle(this._xAxis ??= new THREE.Vector3(1, 0, 0), -Math.PI * tour.turns))
      .multiply((this._twirl ??= new THREE.Quaternion()).setFromAxisAngle(this._yAxis ??= new THREE.Vector3(0, 1, 0), TAU * tour.twirl));
    // Its sides' marks: the one it came onto the rope on the usual way up, the other the other way up, to come up
    // right when it is turned end over end. Spun round its upright instead, the side turned away is set the way
    // the side in view is (changed only while it is turned away: a spin begins and ends square to the reader).
    const up = tour.phase === 'spin' ? mod(Math.round(tour.turns), 2) : null;
    this.faces[tour.base].rotation.z = up === 1 ? Math.PI : 0;
    this.faces[1 - tour.base].rotation.z = up === 0 ? 0 : Math.PI;
  }

  /**
   * The coin lands on the rope and its tour of the tools begins (ropeTour.js), from its place on the rope
   * (seatAt), showing `tool`, as it landed. Its two sides: the one facing the reader now (`base`), and the other,
   * which the toss turns up (balance sets their marks the way up that needs).
   */
  startRope(tool) {
    const tour = startTour(this.active, this.coinTools(), this.seatAt(), tool, reducedMotion ? TIGHTROPE.weight : this.walk.dip);
    // (Back from the about: it comes down on the rope as hard as it left it.)
    if (this.hop.dropped && !reducedMotion) tour.rope.v = TRAMPOLINE.impact * this.dot.r;
    this.hop.dropped = false;
    tour.base = mod(Math.round(this.turn.land / Math.PI), 2);
    tour.clock = performance.now();
    this.balanceLean = { a: 0, v: 0 };
    return tour;
  }

  /**
   * The coin has left the rope (scrolled back onto the book, or jumping into the about). A toss in the air is
   * brought down; where it stood and the tool it showed are kept (seat), so it goes on from there, and comes back
   * to there, with nothing changing in view. Its sides are set back the usual way up: if it is on its other side,
   * that is the same as having turned over the usual way, about its upright (the base of its turn).
   */
  leaveRope() {
    const { c, tool, over } = endTour(this.tour);
    if (over) this.turn.land += Math.PI;
    this.faces.forEach(face => { face.rotation.z = 0; });
    this.seat = { c, tool };
    this.tour = null;
  }

  /**
   * The coin changing hands on its way through the work (the rope, the way to and from it, the hop from the about):
   * wherever the next has it, it goes there from where it was last drawn, over a moment, and never jumps. Not when the
   * page itself has jumped (a link, the scrollbar). Returns whether it is still on its way.
   */
  easeOver(dt, vh) {
    const coin = this.coin, by = this.aboutOn ? (this.hop.phase === 'rope' ? 'down' : this.hop.phase) : this.balancing() ? 'rope' : 'way', ease = this.easing ??= { x: 0, y: 0 };
    // (Off the rope into the hop, and off the card, it leaves from where it stands: only turned back in mid-air, or
    // come to the work, is it handed over.)
    const last = this.drawn, before = this.heldBy, air = before === 'up' || before === 'down';
    const moved = by !== before && (by === 'way' || !this.aboutOn || (air && (by === 'up' || by === 'down')));
    const capped = !this.aboutOn || by === 'down';
    this.heldBy = by;
    if (reducedMotion || !coin.visible || this.k < 1 || Math.abs(this.scrolled) > vh * .4) ease.x = ease.y = 0;
    else if (moved && last) { ease.x = last.x - coin.position.x; ease.y = last.y - coin.position.y; }
    else {
      const k = Math.exp(-dt * 9);
      ease.x *= k;
      ease.y *= k;
      // And never faster than the eye can follow: between the book and the rope it has only a little scroll to go in,
      // and a hard flick is over that in a frame or two.
      const most = FASTEST * vh * Math.max(dt, 1 / 60), x = coin.position.x + ease.x, y = coin.position.y + ease.y;
      const far = last ? Math.hypot(x - last.x, y - last.y) : 0;
      if (capped && far > most) {
        ease.x = last.x + (x - last.x) * most / far - coin.position.x;
        ease.y = last.y + (y - last.y) * most / far - coin.position.y;
      }
    }
    const left = Math.abs(ease.x) + Math.abs(ease.y) > .2;
    if (left) {
      coin.position.x += ease.x;
      coin.position.y += ease.y;
    }
    this.drawn = coin.visible ? { x: coin.position.x, y: coin.position.y } : null;
    return left;
  }

  /** Off the rope: it stands empty, sagging by itself; the coin lands at its place on it (seatAt). */
  restRope(dt) {
    const walk = this.walk, c = this.seatAt();
    // (The hop has the rope while the coin is between it and the card; and it rings out, once the coin is there.)
    if (this.hop.phase === 'up' || this.hop.phase === 'down') return false;
    // (Come back to the rope but not to stand on it, gone on up past it: that landing never was.)
    this.hop.dropped = false;
    if (this.ringRope(dt)) return true;
    if (walk.dip === 0 && walk.c === c && walk.dipV === 0) return false;
    Object.assign(walk, { c, v: 0, dip: 0, dipV: 0, loose: 0 });
    return true;
  }

  /** The rope let go of by the coin (throwRope), ringing out on its own spring (TRAMPOLINE ring). Returns whether it still is. */
  ringRope(dt) {
    const walk = this.walk;
    if (!walk.loose || reducedMotion) return false;
    const [hz, damping] = TRAMPOLINE.ring, w = TAU * hz, steps = Math.max(1, Math.ceil(dt * 240)), h = dt / steps;
    for (let i = 0; i < steps; i++) {
      walk.dipV -= (w * w * walk.dip + 2 * damping * walk.dipV) * h;
      walk.dip += walk.dipV * h;
    }
    if (Math.abs(walk.dip) > .15 || Math.abs(walk.dipV) > 3) return true;
    Object.assign(walk, { dip: 0, dipV: 0, loose: 0 });
    return false;
  }

  /**
   * The rope throwing the coin into the about, `t` of the way through the hop (TRAMPOLINE): driven down under it, then
   * back up with it to its own line. Returns how far down it is, and how squashed the coin is into it (0 → 1); null once
   * it has let go of the coin, when it is left to ring out.
   */
  throwRope(dt, t, c, r) {
    const walk = this.walk, { press, down, deep, least, most, kick } = TRAMPOLINE, bottom = press * down;
    const low = clamp(r * deep, least, most);
    if (t < press) {
      if (this.hop.pressed == null) this.hop.pressed = walk.dip;
      const up = clamp((t - bottom) / (press - bottom), 0, 1), k = smootherStep(clamp(t / bottom, 0, 1));
      Object.assign(walk, { c, dip: t < bottom ? mix(this.hop.pressed, low, k) : low * (1 - up * up), dipV: 0, loose: 0 });
      return { dip: walk.dip, squash: t < bottom ? k : 1 - up * up };
    }
    if (this.hop.pressed != null) {
      this.hop.pressed = null;
      Object.assign(walk, { c, dip: 0, dipV: -kick * 2 * low / ((press - bottom) * (this.hop.time ?? HOP.time)), loose: 1 });
    }
    this.ringRope(dt);
    return null;
  }

  /** Tell components/work how the rope hangs (stage.onRope: where the coin stands on it, how far it gives, how far it sags), when that changes. */
  reportRope() {
    const { c, dip, droop, loose } = this.walk;
    const key = `${c.toFixed(4)}|${dip.toFixed(2)}|${droop}|${loose}`;
    if (key === this.ropeReported) return;
    this.ropeReported = key;
    this.onRope?.(c, dip, droop, loose);
  }

  /** Whether the book is standing shut in view, to be picked up and turned (not yet opened by the scroll). */
  /** The pointer moved: the light it holds moves with it, and the covers and stickers catch it. */
  handlePointer(event) {
    this.pointer.x = event.clientX;
    this.pointer.y = event.clientY;
    if (this.book?.group.visible) this.renderUntil = performance.now() + 60;
  }

  /**
   * Where the reader's hand is (stepBand: the ring's inscription lights under it). A mouse, wherever it is over the page;
   * a finger, while it is down: by its touches, which go on as it scrolls the page, when its pointer has been taken away.
   */
  handleHand(event) {
    if (event.touches) {
      const touch = event.touches[0];
      this.hand = touch ? { x: touch.clientX, y: touch.clientY, finger: true } : null;
    } else if (event.pointerType !== 'touch') {
      this.hand = event.type === 'pointerleave' ? null : { x: event.clientX, y: event.clientY, finger: false };
    }
  }

  /* ----- the stickers ----------------------------------------------- */

  /** The camera's ray through the screen point (x, y), px. */
  rayAt(x, y) {
    const ndc = this._ndc ??= new THREE.Vector2();
    ndc.set(x / this.viewW * 2 - 1, -(y / this.viewH) * 2 + 1);
    this._raycaster ??= new THREE.Raycaster();
    this._raycaster.setFromCamera(ndc, this.camera);
    return this._raycaster.ray;
  }

  /** Whether the stickers can be handled: the book has flown in and its covers are the outside of it. */
  stickersLive() {
    return Boolean(this.engaged && this.book?.group.visible && this.k >= .98 && (this.openDrawn ?? 0) < .5);
  }

  /** The pointer at (x, y) over the book, or gone (null): a sticker under it lifts a corner. Returns whether one is. */
  stickerHover(x, y) {
    if (!this.stickersLive() || x == null) { this.book?.stickers.hover(null); return false; }
    this.book.group.updateMatrixWorld(true);
    return this.book.stickers.hover(this.rayAt(x, y), this.camera);
  }

  /** The link written on the book at (x, y) on the screen ('email'), if there is one and no sticker is over it; else null. */
  linkAt(x, y) {
    if (!this.stickersLive()) return null;
    this.book.group.updateMatrixWorld(true);
    const at = this.book.stickers.coverAt(this.rayAt(x, y), this.camera);
    if (!at || at.sticker) return null;
    return LINKS[at.side].find(box => at.u >= box.u0 && at.u <= box.u1 && at.v >= box.v0 && at.v <= box.v1)?.link ?? null;
  }

  /** Whether a sticker is at (x, y) on the screen, to be taken hold of (nothing is changed by asking). */
  stickerAt(x, y) {
    if (!this.stickersLive()) return false;
    this.book.group.updateMatrixWorld(true);
    return Boolean(this.book.stickers.pick(this.rayAt(x, y), this.camera));
  }

  /** The reader presses at (x, y): if on a sticker, it peels off into their hand. Returns whether it did. */
  stickerDown(x, y) {
    if (!this.stickersLive()) return false;
    this.book.group.updateMatrixWorld(true);
    return this.book.stickers.grab(this.rayAt(x, y), this.camera);
  }

  stickerMove(x, y) {
    this.book.group.updateMatrixWorld(true);
    this.book.stickers.move(this.rayAt(x, y));
  }

  stickerUp() {
    this.book?.stickers.release();
  }

  canHold() {
    return Boolean(this.engaged && this.k >= .98 && (this.openDrawn ?? 0) < .02);
  }

  /** The shut book in the hand: free rotation with damped momentum. */
  stepHold(dt) {
    const hold = this.hold;
    // Where the scroll was when it was last looked at: the reader scrolling on is a sign to straighten it.
    // (The scroll's own way: the book's waits for it to face the reader.)
    if (hold.held) { Object.assign(hold, { idle: 0, facing: false, square: null, kAt: this.kRaw }); return true; }
    // A sticker in the hand: the reader is busy with this cover, and it stays put.
    if (this.book?.stickers?.drag) { Object.assign(hold, { idle: 0, kAt: this.kRaw }); if (!hold.facing) return true; }
    hold.idle = (hold.idle ?? 0) + dt;
    // The reader scrolling on: it turns back to face them, front cover on, the nearest way round, so the coin on it is
    // seen and the book opens toward them.
    if (Math.abs(this.kRaw - (hold.kAt ??= this.kRaw)) > HOLD.onward) hold.facing = true;
    // Let alone a while: square on the cover it was left on, whichever that is.
    else if (hold.idle > HOLD.idle && hold.square == null) hold.square = Math.round((hold.yaw - HOLD.rest.yaw) / Math.PI) * Math.PI;
    if (hold.facing || hold.square != null) {
      const yaw = HOLD.rest.yaw + (hold.facing ? TAU * Math.round((hold.yaw - HOLD.rest.yaw) / TAU) : hold.square);
      if (reducedMotion) Object.assign(hold, { yaw, tip: HOLD.rest.tip, vYaw: 0, vTip: 0 });
      const [w, z] = HOLD.face, steps = Math.max(1, Math.ceil(dt * 240)), h = dt / steps;
      for (let i = 0; i < steps; i++) {
        hold.vYaw += (w * w * (yaw - hold.yaw) - 2 * z * w * hold.vYaw) * h;
        hold.vTip += (w * w * (HOLD.rest.tip - hold.tip) - 2 * z * w * hold.vTip) * h;
        hold.yaw += hold.vYaw * h;
        hold.tip += hold.vTip * h;
      }
      if (Math.abs(yaw - hold.yaw) + Math.abs(HOLD.rest.tip - hold.tip) < 1e-4 && Math.abs(hold.vYaw) + Math.abs(hold.vTip) < 1e-3) {
        Object.assign(hold, { yaw, tip: HOLD.rest.tip, vYaw: 0, vTip: 0 });
        return false;
      }
      return true;
    }
    // Free inspection: keep the released angle, with frame-rate independent inertia.
    const decay = Math.exp(-HOLD.friction * dt);
    const travel = (1 - decay) / HOLD.friction;
    hold.yaw += hold.vYaw * travel;
    hold.tip = clamp(hold.tip + hold.vTip * travel, -HOLD.tip, HOLD.tip);
    hold.vYaw *= decay;
    hold.vTip *= decay;
    if (Math.abs(hold.vYaw) + Math.abs(hold.vTip) < .001) hold.vYaw = hold.vTip = 0;
    // Still, but turned away: it keeps drawing, to count down to turning back.
    return true;
  }

  /** Whether the shut book faces the reader (front cover on, level, to within HOLD.square), so it may open. */
  bookFacing() {
    const hold = this.hold;
    const turn = Math.abs(Math.atan2(Math.sin(hold.yaw - HOLD.rest.yaw), Math.cos(hold.yaw - HOLD.rest.yaw)));
    return !hold.held && turn < HOLD.square && Math.abs(hold.tip - HOLD.rest.tip) < HOLD.square;
  }

  /** Move the book on by `dt`: the hand, the spring, or its own spin. Returns whether it moved. */
  stepLeaf(dt) {
    const leaf = this.leaf;
    // On its own: from rest, a step at a time, round and round, each once the coin has been along the page's tools.
    // (Not once it has gone up off the screen: each project brought on is drawn and written out again, and a page being
    // scrolled far below it stood still for that, every few seconds.)
    if (this.autoplay && !this.workGone() && this.leafMode === 'rest' && this.turnDue(dt)) {
      this.spin = this.nextStep(Math.round(leaf.at));
      this.leafMode = 'spin';
    }
    if (this.leafMode === 'spin') {
      let spin = this.spin;
      if (!this.autoplay) {
        // Stopped (the reader has it): it lands where it was going, or back on the page it was leaving, by the spring.
        const x = spin.clock / spin.duration;
        this.leafTarget = x < .15 ? spin.from : spin.to;
        this.leafMode = 'spring';
        this.spin = null;
        const item = itemAt(this.leafTarget, this.work?.projects.length ?? 1);
        if (!item.cover && item.project !== this.active) {
          this.active = item.project;
          this.onActive?.(item.project);
        }
      } else {
        spin.clock = Math.min(spin.duration, spin.clock + dt);
        const x = spin.clock / spin.duration;
        leaf.at = spin.from + (spin.to - spin.from) * spinEase(x);
        leaf.velocity = (spin.to - spin.from) * spinSpeed(x) / spin.duration;
      }
    }
    if (this.leafMode === 'spring' && stepSpring(leaf, this.leafTarget, dt)) this.leafMode = 'rest';
    // The project on show follows the page nearest its place (the covers show none).
    if (this.leafMode === 'spin' || this.leafMode === 'drag') {
      const item = itemAt(leaf.at, this.work?.projects.length ?? 1);
      if (!item.cover && item.project !== this.active) {
        this.active = item.project;
        this.onActive?.(item.project);
      }
    }
    // Turned: it rests on the page (turnDue).
    if (this.leafMode === 'spin' && this.spin.clock >= this.spin.duration) {
      this.spin = null;
      this.leafMode = 'rest';
      this.rested = 0;
    }
    return this.leafMode !== 'rest';
  }


  /** The reader is over the lamp (`on`): it opens a little wider and glows brighter; off, it settles back. */
  setLit(on) {
    gsap.killTweensOf(this.lit);
    if (reducedMotion) this.lit.amount = on ? 1 : 0;
    else gsap.to(this.lit, { amount: on ? 1 : 0, duration: on ? LIT.on : LIT.off, ease: on ? 'power3.out' : 'power2.inOut' });
    this.renderUntil = performance.now() + 100;
  }

  handleResize() {
    // The full screen's height, which never moves with a phone's address bar (lib/viewport): nothing stretches as it comes and goes.
    const width = window.innerWidth, height = viewHeight();
    if (this.suspended) { this.viewW = null; return; }
    if (width === this.viewW && height === this.viewH && DPR() === this.renderer.getPixelRatio()) return;
    this.viewW = width;
    this.viewH = height;
    this.renderer.setPixelRatio(DPR());
    this.renderer.setSize(width, height, false);
    // The camera sits so that the plane z = 0 is the screen, a pixel a unit.
    const distance = lensDistance(height);
    this.distance = distance;
    this.camera.aspect = width / height;
    this.camera.far = distance + 5000;
    // Nothing comes nearer than a third of the way: the depth buffer's precision is spent on the book, whose
    // sheets lie a fraction of a pixel apart.
    this.camera.near = distance * .3;
    // (Facing the middle of the screen, turned a little toward the pointer by the page's parallax: aimCamera.)
    this.cameraPivot = new THREE.Vector3(width / 2, -height / 2, 0);
    this.aimCamera();
    this.ring?.setView(width, height);
    this.camera.updateProjectionMatrix();
    this.home = null;
    this.renderUntil = performance.now() + 100;
  }

  paint() {
    paintSolid(this.solid, this.palette);
    this.faces.forEach(face => {
      paintSolid(face.material, this.palette);
      const u = face.material.uniforms, dark = isDark(this.palette.figure);
      u.uOnDark.value = dark ? 1 : 0;
      u.uAsciiInk.value.set(dark ? '#c9a15a' : '#25202a');
      u.uAsciiHot.value.set(dark ? '#f0c9d4' : '#87475a');
      // The wall behind him in the photograph, in the site's colours (FACE_FRAGMENT photograph): by day the page's
      // pale ground, its slats shadowed in the accent; by night its deep ground, their faces lit in the accent.
      const { ground, groundEdge, groundRaise, accent } = this.palette, tone = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);
      if (dark) { u.uWallDeep.value.copy(tone(ground, accent, .5)); u.uWallLit.value.copy(tone(groundRaise, accent, .08)); }
      else { u.uWallDeep.value.copy(tone(groundEdge, accent, .12)); u.uWallLit.value.copy(tone(groundRaise, accent, .4)); }
    });
    this.row?.coins.forEach(coin => coin.faces.forEach(face => paintSolid(face.material, this.palette)));
    this.book?.paint(this.palette);
    this.ring?.paint(this.palette);
    this.band?.paint(this.palette);
    this.medal?.paint(this.palette);
    this.medalKey = null;
    this.dropStill();
    this.puzzle?.paint(this.palette);
    this.renderUntil = performance.now() + 100;
  }

  /* ----- the coin ---------------------------------------------------- */

  makeCoin() {
    // Built at radius 1 and scaled: a bevelled disc, the dot of the i.
    const circle = new THREE.Shape();
    circle.absarc(0, 0, 1, 0, Math.PI * 2, false);
    const body = new THREE.ExtrudeGeometry(circle, {
      depth: .14, bevelEnabled: true, bevelThickness: .05, bevelSize: .05, bevelSegments: 3, curveSegments: 128,
    });
    body.translate(0, 0, -.07);
    // coin (place, and stretch along its way) → aligner (turned back, so the stretch never turns the mark) → spinner (its flips).
    this.coin = new THREE.Group();
    this.aligner = new THREE.Group();
    this.spinner = new THREE.Group();
    this.coin.add(this.aligner);
    this.aligner.add(this.spinner);
    this.coinBody = new THREE.Mesh(body, this.solid);
    this.spinner.add(this.coinBody);
    // The ASCII portrait's sources: the characters, and the portrait's light (drawn again once the photo is in).
    const glyphs = new THREE.CanvasTexture(asciiAtlas());
    const redraw = texture => () => { texture.needsUpdate = true; this.renderUntil = performance.now() + 100; };
    const photo = new THREE.CanvasTexture(portraitPhoto());
    photo.colorSpace = THREE.SRGBColorSpace;
    portraitPhoto(redraw(photo));
    // (Where he is in it, for the wall to be set in the site's colours. Data, not colour.)
    const subject = new THREE.TextureLoader().load(PORTRAIT_MASK, () => { this.renderUntil = performance.now() + 100; });
    subject.colorSpace = THREE.NoColorSpace;
    this.asciiTextures = [glyphs, photo, subject];
    this.faces = [0, 1].map(side => {
      const material = new THREE.ShaderMaterial({
        vertexShader: LIT_VERTEX,
        fragmentShader: FACE_FRAGMENT,
        uniforms: {
          uColor: { value: new THREE.Color() },
          uShade: { value: new THREE.Color() },
          uHighlight: { value: new THREE.Color() },
          uMark: { value: new THREE.Color() },
          uRoughness: { value: .48 },
          uMarkOpacity: { value: 0 },
          uMask: { value: this.blankMask() }, uMaskOld: { value: this.blankMask() }, uWipe: { value: 1 },
          uMorphA: { value: this.blankMask() }, uMorphB: { value: this.blankMask() }, uMorph: { value: 0 },
          uMode: { value: 0 }, uOnDark: { value: 0 }, uCells: { value: 42 }, uTime: { value: 0 },
          uGlyphs: { value: glyphs }, uPhoto: { value: photo }, uSubject: { value: subject },
          uWallDeep: { value: new THREE.Color() }, uWallLit: { value: new THREE.Color() },
          uAsciiInk: { value: new THREE.Color() }, uAsciiHot: { value: new THREE.Color() },
        },
      });
      // Clear of the cap and bevel (±.12), and drawn in front of them whatever the
      // depth buffer's precision: the mark never flickers against the coin.
      material.polygonOffset = true;
      material.polygonOffsetFactor = -4;
      material.polygonOffsetUnits = -4;
      const face = new THREE.Mesh(new THREE.CircleGeometry(.97, 128), material);
      face.position.z = side === 0 ? .145 : -.145;
      face.renderOrder = 1;
      if (side === 1) face.rotation.y = Math.PI;
      this.spinner.add(face);
      return face;
    });
    this.coin.visible = false;
    this.coinScene.add(this.coin);
    this.fitCoin(this.hero);
    this.paint();
  }

  /**
   * The coin is the i's dot itself: the same disc, bevel and thickness, scaled
   * so its outer edge is radius 1 (the radius the hero measures in dotPoint),
   * with the marks the same small step proud of it. Otherwise the dot visibly
   * swells and changes shape the moment the stage takes it over.
   */
  fitCoin(scene) {
    const dot = scene?.dot?.geometry;
    if (!dot) return;
    dot.computeBoundingBox();
    const box = dot.boundingBox;
    const centre = box.getCenter(new THREE.Vector3());
    const radius = (box.max.x - box.min.x) / 2;
    this.coinBody.geometry.dispose();
    this.coinBody.geometry = dot.clone().translate(-centre.x, -centre.y, -centre.z).scale(1 / radius, 1 / radius, 1 / radius);
    const z = ((box.max.z - box.min.z) / 2 + .04) / radius;
    this.faces.forEach((face, side) => { face.position.z = side ? -z : z; });
    this.syncRow();
  }

  /**
   * The rest of the row of tools: copies of the coin (the same body and
   * material; faces of their own, for their own marks). The coin from the i
   * is the first of the row; these come out from behind it.
   */
  makeRow() {
    this.row = { coins: [], tools: null, wave: null };
    for (let i = 1; i < ROW_MAX; i++) {
      const group = new THREE.Group(), spinner = new THREE.Group();
      group.add(spinner);
      const body = new THREE.Mesh(this.coinBody.geometry, this.solid);
      spinner.add(body);
      const faces = this.faces.map(face => {
        const copy = new THREE.Mesh(face.geometry, face.material.clone());
        copy.position.copy(face.position);
        copy.rotation.copy(face.rotation);
        copy.renderOrder = face.renderOrder;
        spinner.add(copy);
        return copy;
      });
      faces.forEach(face => { face.material.uniforms.uMarkOpacity.value = 1; });
      group.visible = false;
      this.coinScene.add(group);
      this.row.coins.push({ group, spinner, body, faces });
    }
  }

  /** The copies take the coin's shape whenever it is fitted to the hero's dot. */
  syncRow() {
    this.row?.coins.forEach(coin => {
      coin.body.geometry = this.coinBody.geometry;
      coin.faces.forEach((face, side) => { face.position.z = this.faces[side].position.z; });
    });
  }

  /**
   * The row for this frame: for each coin (0 is the one from the i), its
   * place, radius, size (0 → 1), the tool in front and the tool on its back,
   * and how far it has turned over (0 → π). The row comes out of the first
   * coin with the scroll (splitAt); when the reader moves to another project
   * the coins turn over one after another to its tools, going to its places,
   * coins coming in or going as the number of tools changes. Returns whether
   * it is still turning.
   */
  stepRow(dt) {
    const row = this.row, k = this.k;
    // The book has moved on but the copy has not been laid out for it yet: the row holds as it was until it has.
    if (this.rowState && this.active >= 0 && this.work?.toolsFor !== this.active) return true;
    const tools = this.coinTools();
    const slots = this.work?.tools ?? [];
    const first = slots[0] ?? { x: this.dot.x, y: this.dot.y, r: this.dot.r };
    const same = row.tools && row.tools.length === tools.length && row.tools.every((tool, i) => tool === tools[i]);
    if (!same) {
      // Before the row is out (or with reduced motion) it takes the new tools as they are; after, it turns over to them.
      if (!row.tools || k < ROW.split.start || reducedMotion) { row.tools = tools; row.wave = null; }
      else if (!row.wave) row.wave = { from: row.tools, to: tools, t: 0 };
    }
    let wave = row.wave;
    if (wave) {
      wave.t += dt;
      const n = Math.max(wave.from.length, wave.to.length);
      if (wave.t >= WAVE.turn + WAVE.stagger * (n - 1)) { row.tools = wave.to; row.wave = wave = null; }
    }
    const out = [];
    for (let i = 0; i < ROW_MAX; i++) {
      if (wave) {
        const s = smootherStep(clamp((wave.t - WAVE.stagger * i) / WAVE.turn, 0, 1));
        const coming = i >= wave.from.length, going = i >= wave.to.length;
        if (coming && going) { out.push(null); continue; }
        // In the new project's row, as its copy lays it out (the row moves with the copy, never across it); a
        // coin going carries on past the end of the new row, spaced as it is.
        const last = slots[slots.length - 1] ?? first, prev = slots[slots.length - 2] ?? last;
        const step = slots.length > 1 ? last.x - prev.x : first.r * 2.6;
        const at = slots[i] ?? { x: last.x + step * (i - slots.length + 1), y: last.y, r: last.r };
        out.push({
          x: at.x, y: at.y, r: at.r,
          size: coming ? s : going ? 1 - s : 1,
          front: wave.from[i] ?? wave.to[i], back: wave.to[i] ?? wave.from[i], turn: Math.PI * s,
        });
      } else {
        if (i >= row.tools.length) { out.push(null); continue; }
        const slot = slots[i] ?? first;
        const e = i === 0 ? 1 : splitAt(k, i);
        out.push({ x: mix(first.x, slot.x, e), y: mix(first.y, slot.y, e), r: mix(first.r, slot.r, e), size: e > .001 ? 1 : 0,
          front: row.tools[i], back: row.tools[i], turn: 0 });
      }
    }
    this.rowState = out;
    return Boolean(wave);
  }

  /**
   * A face (its mesh) showing `tool`'s mark, or Saad's face (PORTRAIT in ASCII, MESH in polygons), or (none)
   * nothing; or (LINE) the five years' mark, melting from one stop's to the next's as far as `aboutMorph` says.
   */
  paintFace(face, tool, wipe = false) {
    const u = face.material.uniforms;
    if (tool === LINE) {
      const { from, to, t } = this.aboutMorph ?? {};
      face.userData.tool = LINE;
      u.uMode.value = from ? 3 : 0;
      if (from) { u.uMorphA.value = this.morphFor(from); u.uMorphB.value = this.morphFor(to); u.uMorph.value = t; }
      return;
    }
    const mode = tool === PORTRAIT ? 1 : tool === MESH ? 2 : 0;
    const next = mode || !tool ? null : tool, previous = face.userData.tool === LINE ? null : face.userData.tool ?? null;
    u.uMode.value = mode;
    if (next !== previous) {
      face.userData.tool = next;
      // A mark changing in view on a face that had one is printed on from the middle out; otherwise it is simply there.
      if (wipe && next && previous) { u.uMaskOld.value = u.uMask.value; u.uWipe.value = 0; } else u.uWipe.value = 1;
    }
    u.uMask.value = next ? this.maskFor(next) : this.blankMask();
  }

  blankMask() {
    if (!this.blank) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 4;
      this.blank = new THREE.CanvasTexture(canvas);
    }
    return this.blank;
  }

  /**
   * The tool's face: its official mark in its own colours (coinMarks.js, the same
   * drawing the hero's coin uses), in the version made for this coin's ground.
   */
  maskFor(tool) {
    // (What the coin says in the process: set in the ground's colour, cut through the coin; coinWords.)
    if (tool === MINE || tool === YOURS) return this.wordsFor(tool);
    const dark = isDark(this.palette.figure);
    const key = `${tool}|${dark}`;
    if (this.masks.has(key)) return this.masks.get(key);
    const texture = new THREE.CanvasTexture(markCanvas(tool, dark));
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    this.masks.set(key, texture);
    markCanvas(tool, dark, () => {
      texture.needsUpdate = true;
      this.renderUntil = performance.now() + 100;
      this.uploadAhead();
    });
    return texture;
  }

  /** The coin's words in the process (coinWords), as a face's mark: drawn again once the display face is in. */
  wordsFor(words) {
    const colour = this.palette.ground, key = `${words}|${colour}`;
    if (this.masks.has(key)) return this.masks.get(key);
    const canvas = coinWords(document.createElement('canvas'), colour, -1, words), texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    this.masks.set(key, texture);
    document.fonts?.ready.then(() => {
      coinWords(canvas, colour, -1, words);
      texture.needsUpdate = true;
      this.renderUntil = performance.now() + 100;
    });
    return texture;
  }

  /**
   * What the coin says at `m` in the process (processTransition wordTurn, coinWords), as a face's mark: one canvas, drawn
   * again only as the scroll moves a turn along, and left alone between them.
   */
  coinSays(m) {
    const turn = wordTurn(m, reducedMotion), ground = this.palette.ground;
    let texture = this.masks.get('words:said');
    if (!texture) {
      texture = new THREE.CanvasTexture(document.createElement('canvas'));
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      this.masks.set('words:said', texture);
      this.saidKey = null;
      // (Drawn again once its face is in.)
      loadWordsFace().then(() => { this.saidKey = null; this.renderUntil = performance.now() + 100; });
    }
    const moving = turn && turn.u < 1;
    // Changing: the old saying goes out through the lens over the first half of the turn and the new one comes in
    // through it over the second (coinLens); the first saying, with nothing before it, comes in over the whole turn.
    let say = turn ? turn.to : -1, lensAt = 1;
    if (moving) {
      if (turn.from < 0) lensAt = turn.u;
      else if (turn.u < .5) { say = turn.from; lensAt = 1 - turn.u * 2; } else lensAt = (turn.u - .5) * 2;
    }
    const key = `${say}|${ground}`;
    if (key !== this.saidKey) {
      this.saidKey = key;
      coinWords(texture.image, ground, -1, say, 1);
      texture.needsUpdate = true;
      this.lensKey = null;
    }
    if (lensAt >= 1 || say < 0) return texture;
    this.coinLens ??= new CoinLens(texture.image.width);
    // (The lens eases itself, as in the reference: coinLens.)
    const eased = lensAt;
    // Drawn by the stage's own render, first thing (render): a frame that drew only into the lens's texture would be
    // shown as the canvas is, which the browser has cleared since the last frame, and the coin would be gone for it.
    const lensKey = `${key}|${eased.toFixed(4)}`;
    if (lensKey !== this.lensKey) {
      this.lensKey = lensKey;
      this.lensDue = { texture, eased, seed: say * 7.31, ink: ground };
      this.renderUntil = Math.max(this.renderUntil ?? 0, performance.now() + 34);
    }
    return this.coinLens.texture;
  }

  /**
   * The tool's mark as a shape to melt (coinMarks morphField), for the about's five years: empty until it is made
   * (it is made once its mark is drawn, a moment's work, after that), then the field.
   */
  morphFor(tool) {
    const dark = isDark(this.palette.figure), key = `morph|${tool}|${dark}`;
    if (this.masks.has(key)) return this.masks.get(key);
    const S = MORPH.size, texture = new THREE.DataTexture(new Uint8Array(S * S * 4), S, S, THREE.RGBAFormat);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    this.masks.set(key, texture);
    morphField(tool, dark, ({ data }) => {
      texture.image.data.set(data);
      texture.needsUpdate = true;
      this.renderUntil = performance.now() + 100;
    });
    return texture;
  }

  /** What the coin turns through in the work: the project on show's tools, or with none, the skills. */
  coinTools() {
    return this.active >= 0 ? this.projectTools(this.active) : COIN_SKILLS;
  }

  /**
   * Another tool than `tool`, for the coin to turn up as it is tossed into the about: the next of the project on
   * show's, or (that has one only) of the skills.
   */
  otherTool(tool) {
    const tools = this.coinTools();
    if (tools.length > 1) return tools[mod(tools.indexOf(tool) + 1, tools.length)];
    return COIN_SKILLS.find(skill => skill !== tool) ?? tool;
  }

  /** The tools of project `i` the coin has a face for, in the project's order. */
  projectTools(i) {
    const tools = (this.work?.projects[i]?.tools ?? []).filter(hasMark);
    return tools.length ? tools : ['Custom code'];
  }

  /**
   * Compile an object's drawing code now, while nothing is moving, instead of
   * on the first frame it is shown (which would stall that frame, mid-scroll).
   */
  warm(scene, object, renderer = this.renderer, camera = this.camera) {
    if (!renderer || !object) return Promise.resolve();
    // Hidden or not, everything under `object` is compiled, a piece a frame (gpuWork.js).
    return warmGently(renderer, scene, camera, object);
  }

  /* ----- the journey against the scroll ------------------------------ */

  /** Where the pinned screen has got to: 0 while pinned, then how far it has scrolled off. */
  pinOffset(scroll) {
    const { top, height, vh } = this.work;
    return clamp(scroll, top, top + height - vh) - scroll;
  }

  /**
   * The journey's movements for this scroll. `k` is where the coin is on its
   * way (0 on the letter, 1 the work in view, 2 settled in the work). A future
   * following section can opt into a fold; the current page keeps it open.
   */
  /**
   * Where on the page (px) the work is in view: the scroll at which the book has flown in and stands shut in the
   * middle of the screen, the coin in its seat on the cover, a few px short of `progress` k 2 (OPEN.at), so it has not
   * begun to open and its stickers can be handled. Null before the work is measured.
   */
  workLanding() {
    if (!this.work) return null;
    const { top, vh } = this.work;
    return Math.round(top + SCROLL.ROPE * vh + SCROLL.START + (SCROLL.ZOOM + SCROLL.HOLD + SCROLL.SHUT) * vh - 6);
  }

  progress(scroll, vh) {
    const { top, height } = this.work;
    const s = scroll - top - SCROLL.ROPE * vh;
    const zoomEnd = SCROLL.START + SCROLL.ZOOM * vh;
    const holdEnd = zoomEnd + SCROLL.HOLD * vh;
    const shutEnd = holdEnd + SCROLL.SHUT * vh;
    const recedeEnd = shutEnd + SCROLL.RECEDE * vh;
    const end = height - vh - SCROLL.ROPE * vh;
    const foldStart = end - SCROLL.FOLD * vh;
    const zoom = clamp((s - SCROLL.START) / (zoomEnd - SCROLL.START), 0, 1);
    const shut = clamp((s - holdEnd) / (shutEnd - holdEnd), 0, 1);
    const recede = clamp((s - shutEnd) / (recedeEnd - shutEnd), 0, 1);
    return {
      k: zoom < 1 ? zoom : shut < 1 ? 1 + shut : 2 + recede,
      fold: SCROLL.FOLD > 0 ? clamp((s - foldStart) / Math.max(1, end - foldStart), 0, 1) : 0,
    };
  }

  engage() {
    // The coin carries on from exactly where the dot was: its turn (so its
    // faces).
    this.heroSkill = this.hero.skillCoin?.snapshot();
    this.seal.shown = null;
    const start = this.heroSkill?.angle ?? 0;
    this.turn = {
      start,
      land: (Math.floor(start / Math.PI + 1e-6) + TRAVEL_FLIPS) * Math.PI,
      view: this.heroSkill?.view ?? { yaw: 0, pitch: 0 },
    };
    this.home = this.hero.dotPoint();
    this.k = this.kRaw = 0;
    Object.assign(this.dot, { x: this.home.x, y: this.home.y, z: 0, r: this.home.r });
    this.engaged = true;
    this.hero.setDotHidden(true);
  }

  disengage() {
    this.engaged = false;
    this.k = this.kRaw = 0;
    this.gate = null;
    if (this.tour) this.leaveRope();
    this.seat = null;
    this.coin.visible = false;
    this.book.group.visible = false;
    const home = this.home ?? this.hero.dotPoint();
    this.setTransition(coinTransition(0, { home }, reducedMotion));
    this.row?.coins.forEach(coin => { coin.group.visible = false; });
    // The sections below put away what they show too: once disengaged the frame returns before their steps
    // (stepProcess, stepBand), so a jump from deep in the page to the top would leave the puzzle or the ring drawn
    // over the hero.
    if (this.puzzle) this.puzzle.group.visible = false;
    this.processOn = false;
    this.ring?.hide();
    if (this.band?.group.visible) this.band.hide();
    this.medal?.hide();
    this.bandOn = false;
    // Draw the empty frame now: the scroll may already have stopped, and a
    // coin left painted on this canvas would sit beside the letter's own dot.
    this.renderUntil = performance.now() + 100;
    this.hero.setDotHidden(false);
    this.setPhase('hero');
    this.setRevealed(false);
  }

  setPhase(phase) {
    if (phase === this.phase) return;
    this.phase = phase;
    this.hero?.setOffstage?.(phase === 'work');
    this.work?.onPhase?.(phase);
  }

  setRevealed(revealed) {
    if (revealed === this.revealed) return;
    this.revealed = revealed;
    this.work?.onReveal?.(revealed);
  }

  setTransition(state) {
    const values = [state.work, state.title, state.names, state.details, state.intro ?? 0, state.leave ?? 0, state.lens ?? 0, state.lensX ?? 0, state.lensY ?? 0, state.lensR ?? 0];
    const key = values.map(value => value.toFixed(5)).join('|');
    if (key === this.transitionKey) return;
    this.transitionKey = key;
    this.work?.onTransition?.(state);
  }

  /**
   * The book for this scroll: it flies up from below into the middle of the
   * screen once the coin is there, stands shut, then opens with the scroll
   * and shuts as the reader scrolls back (Book openAngles); after that it
   * turns only to bring another project round. Returns whether it needs drawing.
   */
  stepBook(dt, scroll) {
    const room = this.work.stage, group = this.book.group;
    if (!room) { group.visible = false; return false; }
    // (Far above the screen and at rest: left as it is, its paper not worked out again for no one.)
    if (this.bookAway() && this.leafMode === 'rest' && -this.pinOffset(scroll) > this.work.vh * 1.5 && !this.hold.held) return false;
    // Nowhere to be seen until the coin is in the middle of the screen; then it flies up into view.
    group.visible = this.k >= FLIGHT[0];
    // The way in and out, with the scroll: it opens (the pages flipping over
    // one by one) and shuts as the reader scrolls back up (folding down toward
    // them together). Which of the two it plays follows the scroll's
    // direction, eased, so a change of mind never jumps.
    // It opens only when the reader scrolls on past the book standing shut (k 2 on), and never while it has a
    // reason to stay shut (the stickers, the book turned away: holdingShut), which `k` already waits for (gateK).
    const open = reducedMotion ? (this.k >= OPEN.at && !this.holdingShut() ? 1 : 0) : clamp((this.k - OPEN.at) / BOOK.open, 0, 1);
    if (this.k < this.kWas - 1e-4) this.leaving = true;
    else if (this.k > this.kWas + 1e-4) this.leaving = false;
    this.kWas = this.k;
    const exitWas = this.exit;
    this.exit += ((this.leaving ? 1 : 0) - this.exit) * (reducedMotion ? 1 : 1 - Math.exp(-dt * 7));
    if (Math.abs((this.leaving ? 1 : 0) - this.exit) < 1e-3) this.exit = this.leaving ? 1 : 0;
    const stepped = this.stepLeaf(dt);
    const held = this.stepHold(dt);
    // Standing shut and not in the hand, it floats: rising and settling a little, turning a little either way,
    // as a thing does that is waiting to be picked up. It comes in with the stretch and goes as it opens.
    this.floatTime = (this.floatTime ?? 0) + dt;
    const floating = reducedMotion ? 0 : smootherStep(clamp((this.k - 1) / .2, 0, 1)) * (1 - clamp((this.openDrawn ?? 0) / .1, 0, 1)) * (this.hold.held ? 0 : 1);
    this.floatAmount = (this.floatAmount ?? 0) + (floating - (this.floatAmount ?? 0)) * (1 - Math.exp(-dt * 3));
    const f = this.floatAmount, ft = this.floatTime;
    const bob = Math.sin(ft * 1.2) * 9 * f;
    const sway = (Math.sin(ft * .7) * .07 + Math.sin(ft * 1.9) * .015) * f;
    const nod = Math.sin(ft * .95 + 1.3) * .035 * f;
    // From standing shut to the open book's angle, place and size as it starts to open.
    const turn = reducedMotion ? (open > 0 ? 1 : 0) : smootherStep(clamp(open / OPEN.turn, 0, 1));
    // Shut, it stands in the middle of the room under the header, SHUT of it tall (or wide, on a narrow screen);
    // open, it is sized so the whole open book stays inside its room, whatever the screen (fitBook).
    const W = window.innerWidth, vh = this.work.vh;
    const tall = 1 + 2 * MAKE.cover.margin / PAGE_ASPECT;
    const { size: shutSize, cy: shutCentre } = this.shutBox();
    const fit = this.fitBook(room);
    this.book.setSize(shutSize + (fit.width - shutSize) * turn);
    // The entry: it flies up from below the screen, head first and leaning into it, fast off the mark and
    // slowing as it arrives, turning and banking, and straightens as it comes to a stop; its pages fan with the
    // motion (Book's ajar and riffle) and settle as it comes to rest.
    const flight = clamp((this.k - FLIGHT[0]) / (FLIGHT[1] - FLIGHT[0]), 0, 1);
    const entry = reducedMotion ? 0 : 1 - smootherStep(flight);
    const rise = reducedMotion ? 1 : 1 - (1 - flight) ** 3;
    const bank = reducedMotion ? 0 : ENTRY.bank * Math.sin(Math.PI * 2 * flight) * (1 - flight);
    // Shut, it stands as a book stands, spine on the left, the front cover to the reader, in the reader's hand
    // (turned and tipped about its own middle).
    const q = this._q ??= new THREE.Quaternion(), qOpen = this._qOpen ??= new THREE.Quaternion();
    const euler = this._euler ??= new THREE.Euler();
    const hand = this._hand ??= new THREE.Quaternion(), step = this._step ??= new THREE.Quaternion();
    hand.setFromEuler(euler.set(this.hold.tip + nod, 0, 0)).multiply(step.setFromEuler(euler.set(0, this.hold.yaw + sway, 0)));
    q.setFromEuler(euler.set(ENTRY.pitch * entry, ENTRY.yaw * entry, ENTRY.roll * entry + bank))
      .multiply(hand).multiply(UPRIGHT);
    // Open, at the open book's angle, as it has always been (Book.VIEW).
    qOpen.setFromEuler(euler.set(VIEW.pitch, VIEW.yaw, VIEW.roll));
    const middle = this._middle ??= new THREE.Vector3();
    middle.set(0, this.book.length * (1 + MAKE.cover.overhang - MAKE.cover.lip) / 2, 0).applyQuaternion(q);
    const pin = this.pinOffset(scroll);
    const shutX = W / 2 - middle.x, shutY = -(shutCentre + pin) - middle.y;
    const openX = room.x + fit.dx, openY = -(room.y + fit.dy + pin);
    group.quaternion.copy(q).slerp(qOpen, turn);
    group.position.set(shutX + (openX - shutX) * turn, shutY + (openY - shutY) * turn, 0);
    // From wholly below the bottom of the screen (tipped as it is there, it reaches a little further).
    group.position.y -= (1 - rise) * (vh - shutCentre + this.book.width * tall * .75 + ENTRY.below);
    group.position.y += bob * (1 - turn);

    const shaking = this.shakeBook(group);

    const at = this.leaf.at;
    const lit = this.lit.amount;
    const moved = at !== this.leafDrawn || lit !== this.litDrawn || open !== this.openDrawn || this.exit !== exitWas;
    this.openDrawn = open;
    this.leafDrawn = at;
    this.litDrawn = lit;
    // The paper goes on settling for a moment after everything else has stopped.
    const settling = this.book.update(at, this.lens, open, this.exit, lit, reducedMotion ? 0 : dt);
    // The coin sticker on the front cover, on the pinned screen, for the coin to land on (and leave from).
    if (COVER_STICKER) {
      const centre = this._stickerCentre ??= new THREE.Vector3(), edge = this._stickerEdge ??= new THREE.Vector3();
      this.book.coverPoint(COVER_STICKER.u, COVER_STICKER.v, COVER_STICKER.r, centre, edge);
      // The sticker in the world: where it is, how big, which way the cover faces, which way is up on it.
      const matrix = this.book.covers[1].matrixWorld;
      const pose = this.coverPose ??= { centre: new THREE.Vector3(), normal: new THREE.Vector3(), up: new THREE.Vector3(), r: 1, facing: 1 };
      pose.centre.copy(centre);
      pose.r = centre.distanceTo(edge);
      pose.normal.setFromMatrixColumn(matrix, 1).normalize();
      pose.up.set(Math.sin(COVER_STICKER.a), 0, -Math.cos(COVER_STICKER.a)).transformDirection(matrix);
      this._toCamera ??= new THREE.Vector3();
      this._toCamera.copy(this.camera.position).sub(centre).normalize();
      pose.facing = pose.normal.dot(this._toCamera);
      const W = this.viewW, H = this.viewH, pin = this.pinOffset(scroll);
      centre.project(this.camera); edge.project(this.camera);
      const cx = (centre.x + 1) / 2 * W, cy = (1 - centre.y) / 2 * H;
      const ex = (edge.x + 1) / 2 * W, ey = (1 - edge.y) / 2 * H;
      this.coverAt = { x: cx, y: cy - pin, r: Math.hypot(ex - cx, ey - cy) };
    }
    return moved || stepped || settling || held || shaking || this.floatAmount > 1e-3 || gsap.isTweening(this.lit);
  }

  /**
   * The book shaken by the coin in its seat (SHAKE), on top of wherever it is
   * this frame: trembling as the coin fights the stickers piled on it, harder
   * and harder, knocked down each time it heaves; kicked as it breaks out,
   * and pressed down again by its weight as it drops back into its seat. Turned
   * about the book's middle, so the coin on its cover goes with it. Returns
   * whether it is shaking.
   */
  shakeBook(group) {
    if (reducedMotion) return false;
    const escape = this.escape, now = performance.now(), t = now / 1000;
    let x = 0, y = 0, roll = 0, tip = 0;
    const fight = (this.struggle ?? 0) ** 1.5;
    if (fight > 0) {
      const knock = Math.max(0, Math.sin(TAU * SHAKE.knock * t + Math.sin(t * 2.3))) ** 6;
      x += fight * SHAKE.tremble * (Math.sin(t * 61) * .6 + Math.sin(t * 97 + 1.1) * .4);
      y += fight * (SHAKE.tremble * .7 * Math.sin(t * 73 + .4) - SHAKE.thump * knock);
      roll += fight * SHAKE.roll * (Math.sin(t * 47 + .7) * .7 + Math.sin(t * 89) * .3);
      tip += fight * SHAKE.tip * knock;
    }
    if (escape?.free) {
      // Each a blow that rings out: down first, back up past where it was, and settling.
      const s = (now - escape.freeAt) / 1000;
      const ring = (from, amount) => { const u = s - from; return u < 0 || u > 1.4 ? 0 : amount * Math.exp(-u * SHAKE.decay) * Math.sin(u * SHAKE.ring); };
      const kick = ring(0, 1), land = ring(ESCAPE.popTime, .75);
      y -= SHAKE.drop * (kick + land);
      tip += SHAKE.tip * 2 * (kick + land);
      roll += SHAKE.roll * 2 * kick;
    }
    if (!x && !y && !roll && !tip) return false;
    // About its middle: where the middle is now, turned by the shake, put back where it was.
    const { overhang, lip } = MAKE.cover;
    const pivot = this._pivot ??= new THREE.Vector3(), shake = this._shake ??= new THREE.Quaternion();
    pivot.set(0, this.book.length * (1 + overhang - lip) / 2, 0).applyQuaternion(group.quaternion);
    const euler = this._shakeEuler ??= new THREE.Euler();
    shake.setFromEuler(euler.set(tip, 0, roll));
    group.quaternion.premultiply(shake);
    group.position.add(pivot).sub(pivot.applyQuaternion(shake));
    group.position.x += x;
    group.position.y += y;
    return true;
  }

  /**
   * The shut book (SHUT), for this screen: its size (Book setSize), the middle
   * of the room it stands in (`cy`, px on the pinned screen), and its outline
   * on the screen (`w`, `h`), told to the journey (onShut) whenever it changes,
   * for the lines about it to be set round it.
   */
  shutBox() {
    const W = window.innerWidth, vh = this.work.vh, stacked = Boolean(this.work.stacked);
    // (Clear of the strip at the bottom a phone's address bar can cover.)
    const top = clamp(this.work.shutTop ?? 0, 0, vh * .5), room = vh - top - (this.work.barInset ?? 0);
    const tall = 1 + 2 * MAKE.cover.margin / PAGE_ASPECT, wide = (1 + MAKE.cover.overhang + MAKE.cover.lip) / PAGE_ASPECT;
    const height = stacked ? room * SHUT.stackedHeight : Math.min(SHUT.height * vh, room * SHUT.fill);
    const size = Math.min(height / tall, (stacked ? SHUT.stackedWidth : SHUT.width) * W / wide);
    const box = { size, cy: top + room / 2, w: size * wide, h: size * tall, top };
    const key = [box.w, box.h, top, box.cy].map(Math.round).join('|');
    if (key !== this.shutKey) { this.shutKey = key; this.work.onShut?.(box); }
    return box;
  }

  /**
   * The book's size and place in its room (`.work__stage`, measured by the
   * journey): as big as BOOK allows, but never past the room's edges, so it
   * never runs into the copy beside or below it. Seen from the side (VIEW), the
   * open book's ring of pages reaches well beyond its width, so its real
   * outline on screen is measured (the open ring, its covers and a margin for
   * the lean toward the pointer, projected through the camera), it is shrunk
   * until that fits and moved so that it is centred. Worked out once per room
   * and screen size, never with the scroll, so the book never changes size as
   * the reader scrolls.
   */
  fitBook(room) {
    const W = this.viewW, H = this.viewH;
    const key = [room.x, room.y, room.w, room.h, W, H].map(Math.round).join('|');
    if (this.bookFit?.key === key) return this.bookFit;
    const most = Math.min(room.w * BOOK.width, room.h * BOOK.height * .5 * PAGE_ASPECT);
    // (In a low room, a phone's, next to none: the room is kept clear of the copy as it is, and the book is small.)
    const pad = room.h < 260 ? 2 : Math.max(8, Math.min(room.w, room.h) * .03);
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(VIEW.pitch, VIEW.yaw, VIEW.roll));
    const matrix = new THREE.Matrix4(), point = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    let width = most, dx = 0, dy = 0;
    for (let pass = 0; pass < 5; pass++) {
      const L = width / PAGE_ASPECT;
      // The open book's envelope: its ring (the covers' reach, and a little for the paper's bend and the lean), the length of its covers along the spine.
      const reach = L * (1 + MAKE.cover.overhang) * 1.06;
      const half = width / 2 + L * MAKE.cover.margin + 2;
      matrix.compose(point.set(room.x + dx, -(room.y + dy), 0), turn, one);
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const x of [-half, half]) for (let a = 0; a < 36; a++) {
        const t = a / 36 * Math.PI * 2;
        point.set(x, Math.cos(t) * reach, Math.sin(t) * reach).applyMatrix4(matrix).project(this.camera);
        const sx = (point.x + 1) / 2 * W, sy = (1 - point.y) / 2 * H;
        minX = Math.min(minX, sx); maxX = Math.max(maxX, sx); minY = Math.min(minY, sy); maxY = Math.max(maxY, sy);
      }
      const scale = Math.min((room.w - 2 * pad) / (maxX - minX), (room.h - 2 * pad) / (maxY - minY));
      width = Math.min(most, width * scale);
      dx += room.x - (minX + maxX) / 2;
      dy += room.y - (minY + maxY) / 2;
    }
    this.bookFit = { key, width, dx, dy };
    return this.bookFit;
  }

  /** Where the coin is on screen for this scroll: on the i, then at its place in the work. */
  stepDot(dt, kTarget, scroll, vh) {
    const was = this.k;
    // Lenis already smooths this position. A second spring would desync the DOM.
    // The scroll's way, and the way the book and all after it follow: held at the shut book while it has a reason
    // to stay shut, then opening as the reader scrolls on (gateK). The copy, the rope and the coin follow it too.
    this.kRaw = kTarget;
    this.k = this.gateK(kTarget, dt);
    if (!this.home) this.home = this.hero.dotPoint();
    // The coin comes off the i to the dead middle of the screen, nearer (bigger) as it goes, and back to its own
    // size there; the book flies up to it, and it sticks to the cover; later it goes to the first of the project's tools.
    const W = window.innerWidth, home = this.home;
    // (The middle of the room the shut book will stand in, for the book to fly up to it.)
    const centre = { x: W / 2, y: this.shutBox().cy, r: Math.max(home.r * NEAR.times, Math.min(W, vh) * NEAR.most) };
    const first = this.work.rope ? this.ropeSeat() : this.work.tools?.[0];
    const pose = coinTransition(this.k, { home, centre, first, cover: this.coverAt }, reducedMotion);
    this.pose = pose;
    this.shown = pose;
    const dot = this.dot;
    dot.z = 0;
    dot.r = pose.radius;
    dot.x = pose.x;
    dot.y = pose.y + this.pinOffset(scroll);
    // The window onto the work grows out of the coin's edge to the screen's
    // farthest corner. It starts at the coin's own size, so nothing pops in round it.
    const far = Math.hypot(Math.max(dot.x, W - dot.x), Math.max(dot.y, vh - dot.y)) + 4;
    const lensR = pose.lens > 0 ? dot.r + (far - dot.r) * pose.lens : 0;
    this.setTransition({ ...pose, lensX: dot.x, lensY: dot.y, lensR });
    this.sealGliding = false;
    // The book is only drawn inside the window while it opens (drawing-buffer px, from the bottom).
    const dpr = this.renderer.getPixelRatio();
    this.lens.set(dot.x * dpr, (vh - dot.y) * dpr, pose.lens < .999 ? Math.max(.5, lensR) * dpr : 0);
    return this.k !== was;
  }

  /** The book, the coin, then the rope over them (or, in the hop, the coin over the rope), each with a fresh depth buffer. */
  /**
   * The camera, from in front of the middle of the screen, turned round it a little toward the pointer (lib/parallax):
   * the whole stage (the book, the coin wherever it is, the puzzle) is seen from that angle. The plane z = 0 still
   * meets the screen at its middle, so what sits on the page's own places stays on them; what stands out of it turns.
   */
  aimCamera() {
    if (!this.cameraPivot) return;
    aim(this.camera, this.cameraPivot, this.distance);
  }

  /** Draw, unless the canvas already shows just this (drawnState): the steps ask for as long as they are on the screen. */
  renderIfChanged() {
    this.aimCamera();
    const { position: p, quaternion: q } = this.camera;
    const scenes = this._scenes ??= [];
    scenes.length = 0;
    scenes.push(this.bookAway() ? null : this.workScene, this.puzzle?.group.visible ? this.puzzle.scene : null, this.coinScene, this.uiScene);
    for (let i = 0; i < (this.echoesOut || 0); i++) scenes.push(this.echoes[i]);
    const changed = (this.drawnState ??= new DrawnState()).changed(scenes, [
      p.x, p.y, p.z, q.x, q.y, q.z, q.w, this.viewW, this.viewH, this.renderer.getPixelRatio(), this.puzzleFoot ?? -1,
      this.echoesOut || 0, this.tightrope ?? 0, this.coinSeated ? 1 : 0, this.pose?.onBook ? 1 : 0,
    ]);
    // (Asked for outright, or the coin's words about to be drawn again through its lens, which no value shows.)
    if (changed || this.lensDue || performance.now() < this.renderUntil) this.render();
  }

  /** Whether the work's screen has gone, whole, off the top of the screen. */
  workGone() {
    return Boolean(this.work) && -this.pinOffset(window.scrollY) >= this.work.vh;
  }

  /** Whether the open book has gone up off the top of the screen with the work's: still there, and not to be drawn. */
  bookAway() {
    const { group, length } = this.book ?? {};
    return Boolean(this.engaged && group && group.position.y > length * 3);
  }

  render() {
    this.renderCount = (this.renderCount ?? 0) + 1;
    this.aimCamera();
    // What the coin says, through its lens, if that changed since the last frame (coinSays).
    if (this.lensDue) { const { texture, eased, seed, ink } = this.lensDue; this.lensDue = null; this.coinLens.draw(this.renderer, texture, eased, seed, ink); }
    let drawn = 0;
    const count = () => { drawn += this.renderer.info.render.calls; };
    this.renderer.clear();
    if (!this.bookAway()) { this.renderer.render(this.workScene, this.camera); count(); }
    // The coin over everything, except while it lies in its seat on the cover: then it is part of the book.
    if (!(this.coinSeated && this.coin.visible && this.pose?.onBook)) this.renderer.clearDepth();
    // The process's puzzle (the coin in pieces), down to the foot of its screen.
    if (this.puzzle?.group.visible) {
      const height = this.viewH || window.innerHeight, below = clamp(this.puzzleFoot ?? height, 0, height);
      this.renderer.setScissorTest(true);
      this.renderer.setScissor(0, height - below, this.viewW || window.innerWidth, below);
      this.renderer.render(this.puzzle.scene, this.camera);
      count();
      this.renderer.setScissorTest(false);
    }
    // The rope stays still on the screen, always, as the page's own controls do (the camera straight on for it): as
    // the scrollbar at the edge, and as the tightrope in the project's copy, where its ends are tied to the posts,
    // which are the page's own (Work.css .work__tools::before, ::after). Turned with the parallax, it came off them.
    // It is over the coin, but for the hop: over the rope into the about and back, the coin comes past in front of it.
    const drawRope = () => {
      this.renderer.clearDepth();
      if (this.cameraPivot) aim(this.camera, this.cameraPivot, this.distance, 0);
      this.renderer.render(this.uiScene, this.camera);
      this.aimCamera();
      count();
    };
    const inFront = this.hop.phase === 'up' || this.hop.phase === 'down';
    if (inFront) { drawRope(); this.renderer.clearDepth(); }
    // The coin turns with the book while it is on it; off it, as it comes onto the tightrope, it keeps as still as the
    // rope it stands on (below), or the parallax would lift it off the rope.
    const coinTurn = this.pose?.onBook ? 1 : 1 - Math.min(this.tightrope ?? 0, 1 - (this.ropeAway ?? 0));
    if (this.cameraPivot && coinTurn < 1) aim(this.camera, this.cameraPivot, this.distance, coinTurn);
    // The coin's echoes (stepEchoes), the furthest back first, each drawn whole over the ones before it, and the coin
    // whole over them all: a stack of coins, never one through another.
    if (this.echoesOut) {
      for (let i = this.echoesOut - 1; i >= 0; i--) {
        this.renderer.clearDepth();
        this.renderer.render(this.echoes[i], this.camera);
        count();
      }
      this.renderer.clearDepth();
    }
    this.renderer.render(this.coinScene, this.camera);
    count();
    if (inFront) this.aimCamera();
    else drawRope();
    // Nothing on it: a full-screen sheet of nothing the browser need not blend over the page.
    const empty = drawn === 0;
    if (empty !== this.canvasEmpty) { this.canvasEmpty = empty; this.renderer.domElement.style.visibility = empty ? 'hidden' : ''; }
  }

  /* ----- the about: the other side of the coin ----------------------- */

  /* ----- the contact: the coin, struck ---------------------------------- */

  /**
   * The contact (components/contact): `{ proxy, pose, step }`. The coin there is the ring's own, shut again (stepBand) and
   * pressed with Saad's mark (Medal). It stands where `proxy` is, an element on the page the size of it; or, tossed into
   * the hat, at `pose.at`, `{ x, y, r }` px on the screen. `pose`, changed by the contact: whether it is `shown`, how much
   * nearer it is held (`lift`), how far it is turned over (`spin`) and its lean (`tiltX`, `tiltY`; rad). `step`, called
   * first each frame, lets the contact set them. `open`, 0 or
   * 1, whether it is cut into its pieces; `out0`…`out3`, how far out each is, and `glow0`…`glow3`, how its cut edges glow.
   */
  setContact(contact) {
    this.contact = contact;
    this.medalKey = this.stillPen = null;
    this.stillOn = undefined;
    this.dropStill();
    this.renderUntil = performance.now() + 100;
    if (contact && this.medal && !this.building) afterLoader(() => this.engraveMedal(), 'medal');
  }

  engraveMedal() {
    this.warm(this.coinScene, this.medal?.group);
    this.medal?.engrave(window.innerWidth <= 600 ? 768 : 1024).then(() => { this.medalKey = null; this.medalReady = true; this.dropStill(); this.renderUntil = performance.now() + 100; });
  }

  /**
   * Where the coin is on its way from the ring's screen to the contact's place for it, `e` of the way (joinTransition):
   * `{ x, y, r }`, px on the screen. (With nowhere to go, the form sent and its place gone, it stays in the middle.)
   * On a touch screen its place scrolls in with the page: it shuts where that will be as the ring's scroll ends, still
   * on the screen, and goes with the page only from there, as a picture on it (keepStill).
   */
  joinPlace(e, travel) {
    const more = this.about?.more, box = this.contact?.proxy.getBoundingClientRect();
    if (!box?.width) return null;
    const to = { x: box.left + box.width / 2, y: box.top + box.height / 2, r: box.width / 2 };
    if (e >= 1 || !more) return to;
    if (this.contact.still) to.y -= (1 - this.joinedOn) * more.vh;
    const { x, y } = more.spot, r = more.spot.r / BAND.outer;
    // (Across before it is down: round the form, not over it.)
    const over = 1 - (1 - travel) ** 2;
    return { x: x + (to.x - x) * over, y: y + (to.y - y) * travel, r: r + (to.r - r) * travel };
  }

  /**
   * On a touch screen the finger moves the page before anything drawn over it can follow, so a coin drawn here shook
   * against the form it stands by. So there, in its place, it is a picture on the page (`contact.still`, a 2D canvas),
   * and the browser itself scrolls it with the form. Copying it holds a phone up for two frames or more, so it is never
   * done as the page moves: it is made once the page is still (`STILL_AFTER`), long before the form is come to, and
   * again whenever the coin has come to look any different. Until then the coin is drawn here, as it is elsewhere.
   */
  keepStill(now, scrolling) {
    const { contact, medal } = this;
    if (!contact?.still || !medal || !this.medalReady) return;
    if (scrolling) { this.stillFrom = now; this.nextLook = null; return; }
    if (now - (this.stillFrom ?? 0) < STILL_AFTER || contact.pose.at || !contact.pose.shown) return;
    const box = contact.proxy.getBoundingClientRect();
    if (!box.width) return;
    // (Where it stands as the form is held, all of it on the screen, wherever the page is now.)
    const place = { x: box.left + box.width / 2, y: box.top + box.height / 2 - contact.proxy.closest('.contact__pin').getBoundingClientRect().top, r: box.width / 2 };
    const pose = this.medalPose(place, 1), look = this.lookOf(pose), settled = look === this.nextLook, ratio = this.renderer.getPixelRatio();
    this.nextLook = look;
    if (!settled || (look === this.stillLook && ratio === this.stillRatio)) return;
    this.takeStill(pose);
    this.stillLook = look;
    this.stillRatio = ratio;
  }

  /** The coin alone, drawn at `pose` and copied (in the same task, or the drawing is gone), and this canvas put back as it was. */
  takeStill(pose) {
    const { x, y } = pose, canvas = this.contact.still, half = Math.ceil(pose.r * STILL), dpr = this.renderer.getPixelRatio();
    const sx = Math.round((x - half) * dpr), sy = Math.round((y - half) * dpr), size = Math.round(half * 2 * dpr);
    const shown = this.medal.group.visible, others = this.coinScene.children.filter(child => child !== this.medal.group && !child.isLight && child.visible);
    others.forEach(child => { child.visible = false; });
    this.medal.place(pose);
    if (this.cameraPivot) aim(this.camera, this.cameraPivot, this.distance, 0);
    this.renderer.clear();
    this.renderer.render(this.coinScene, this.camera);
    const pen = this.stillPen ??= canvas.getContext('2d');
    if (canvas.width !== size) canvas.width = canvas.height = size;
    else pen.clearRect(0, 0, size, size);
    // (Where those whole pixels are, from the middle of its place.)
    const width = `${size / dpr}px`;
    Object.assign(canvas.style, { width, height: width, left: `calc(50% + ${(sx / dpr - x).toFixed(3)}px)`, top: `calc(50% + ${(sy / dpr - y).toFixed(3)}px)` });
    pen.drawImage(this.renderer.domElement, sx, sy, size, size, 0, 0, size, size);
    others.forEach(child => { child.visible = true; });
    this.medalKey = null;
    if (!shown) this.medal.hide();
    this.render();
  }

  /** What the coin in the contact looks like, `e` of the way there, at `at` (`{ x, y, r }`, px on the screen). */
  medalPose(at, e) {
    const { pose } = this.contact, t = joinTransition(e);
    // (Coming in, it leans into its place and out again, so the light runs over what is being struck.)
    const swing = Math.sin(Math.PI * clamp((e - JOIN.LOCK) / (1 - JOIN.LOCK), 0, 1));
    return {
      x: at.x, y: at.y, r: at.r * (1 + pose.lift), spin: pose.spin, tiltX: pose.tiltX + swing * .22, tiltY: pose.tiltY - swing * .5,
      strike: t.strike, weld: t.weld, open: pose.open && t.cut,
      out: [pose.out0, pose.out1, pose.out2, pose.out3].map(v => v * t.out),
      glow: [pose.glow0, pose.glow1, pose.glow2, pose.glow3].map(v => Math.max(v, pose.open ? Math.sin(Math.PI * clamp((t.cut + t.out) / 2, 0, 1)) : 0)),
    };
  }

  /** All of that but how far down the screen it is, which is the page's to say. (Nor how finely it is drawn: a coarser canvas mid-scroll leaves the picture up, keepStill.) */
  lookOf(pose) {
    return [pose.x, pose.r, pose.spin, pose.tiltX, pose.tiltY, pose.strike, pose.weld, pose.open, ...pose.out, ...pose.glow].map(v => Number(v).toFixed(3)).join();
  }

  /** The picture on the page, or the coin drawn here: one or the other. */
  showStill(on) {
    if (on === this.stillOn) return;
    this.stillOn = on;
    this.contact.still.style.visibility = on ? 'visible' : 'hidden';
  }

  dropStill() {
    this.stillLook = this.nextLook = null;
    if (this.contact?.still) this.showStill(false);
  }

  /** The coin in the contact, this frame. Returns whether to draw. */
  stepContact() {
    const pose = this.contact?.pose, medal = this.medal, vh = this.viewH || window.innerHeight;
    let e = this.joined ?? 0;
    if (!medal) return false;
    // (Taken along by the page, or let go of it, as the page will be by the time this is seen, HANDED frames on: or it
    // stood there a moment after its place had gone on, and caught up at a jump.)
    if (this.contact?.still && this.stillLook && !pose.at && !reducedMotion && e >= JOIN.CUT[1]) {
      const ahead = this.joinedOn + clamp(this.scrolled * HANDED / vh, -.08, .08);
      if (ahead >= 1) e = 1;
      else if (e >= 1) e = 1 - 1e-6;
    }
    this.contact?.step?.();
    // (Coming apart goes on a little past the ring's own scroll, as the form stands still.)
    const on = e >= 1 ? Math.max(1, this.joinedOn ?? 1.1) : e;
    const at = pose?.shown && (pose.at ? e >= 1 : e >= JOIN.LOCK) ? pose.at ?? this.joinPlace(e, joinTransition(on).travel) : null;
    const now = at && this.medalPose(at, on);
    if (this.contact?.still) {
      const still = Boolean(now && !pose.at && e >= 1 && this.stillLook && this.lookOf(now) === this.stillLook);
      this.showStill(still);
      if (still) {
        if (!medal.group.visible) return false;
        medal.hide();
        this.medalKey = null;
        return true;
      }
    }
    if (!at || at.r <= 0 || at.y + at.r * 1.5 < 0 || at.y - at.r * 1.5 > vh) {
      if (!medal.group.visible) return false;
      medal.hide();
      this.medalKey = null;
      return true;
    }
    // (Still, and as it was: nothing to draw.)
    const key = Object.values(now).flat().map(v => v.toFixed(4)).join();
    if (medal.group.visible && key === this.medalKey) return false;
    this.medalKey = key;
    medal.place(now);
    return true;
  }

  /* ----- the process: the puzzle --------------------------------------- */

  /**
   * The process, laid out by components/process: `{ top, height, vh, disc, spots, labels, tall }` — its place on
   * the page (px); and on the pinned screen
   * the coin's place, `{ x, y, r }`, where each of its eight outer pieces goes as it comes apart (`spots`), what each is
   * (`labels`), and whether the screen is upright (Puzzle begin).
   */
  setProcess(process) {
    this.process = process;
    this.puzzleBuilt = false;
    // (Its pieces made ahead, in a quiet moment, not in the frame the blade first cuts: buildPuzzle.)
    afterLoader(() => this.buildPuzzle(true), 'puzzle');
    this.renderUntil = performance.now() + 100;
  }

  /**
   * The process, this frame (processTransition has the choreography, all of it with the scroll). The coin comes over
   * from the five years to its place in the middle of this screen, face on, his words on it (stepAbout: until then it
   * is the about's). There, once the light starts to show its seams, the puzzle takes
   * over from it (Puzzle place): the coin itself in pieces, put together, the same size, thickness and light, so what
   * changes in view is only the seams coming up; it opens, scatters and is drawn back in, and once its seams have shut
   * again the coin takes over from it, where it is. Returns whether to draw.
   */
  stepProcess(dt, scroll) {
    const process = this.process, coin = this.coin, puzzle = this.puzzle;
    if (!process || !puzzle) return false;
    const vh = process.vh, m = (scroll - process.top) / vh, end = (process.height - vh) / vh;
    // (Before it the about has the coin, and after it the ring's screen does: stepBand.)
    if (m <= -1 || m > end) {
      if (puzzle.group.visible) puzzle.group.visible = false;
      return this.processOn !== (this.processOn = false);
    }
    this.processOn = true;
    const t = processTransition(m, reducedMotion);
    const off = clamp(scroll, process.top, process.top + process.height - vh) - scroll;
    const { disc } = process;
    // (Until it has come over from the five years, the coin is the about's: stepAbout.)
    if (m < 0) {
      if (puzzle.group.visible) puzzle.group.visible = false;
      return true;
    }
    // The coin itself, whenever it is whole: here while its seams are shut.
    if (t.reveal <= .001) {
      puzzle.group.visible = false;
      coin.visible = true;
      coin.position.set(disc.x, -(disc.y + off), 0);
      coin.scale.setScalar(disc.r);
      coin.quaternion.identity();
      this.aligner.rotation.set(0, 0, 0);
      this.ring?.hide();
      // What it says on both sides (whichever is up), face on (coinSays).
      this.faces.forEach(side => {
        this.paintFace(side, YOURS);
        side.material.uniforms.uMask.value = this.coinSays(m);
        side.material.uniforms.uMarkOpacity.value = 1;
      });
      this.spinner.rotation.y = Math.round(this.spinner.rotation.y / Math.PI) * Math.PI;
      return true;
    }
    // Opened up: the puzzle, as thick as the coin is at its size.
    coin.visible = false;
    this.ring?.hide();
    this.buildPuzzle();
    puzzle.group.visible = true;
    // (Cut off at the foot of its screen only: a piece may pass up through the head, behind the clock.)
    this.puzzleFoot = off + vh;
    puzzle.place({ m, off, t, words: this.coinSays(m), reduced: reducedMotion });
    return true;
  }

  /**
   * The process's puzzle, as thick as the coin is at its size there (once for each layout: Puzzle begin). `ahead` of being
   * needed, a part to an idle moment: all of it at once froze a phone for a third of a second.
   */
  buildPuzzle(ahead = false) {
    const process = this.process, puzzle = this.puzzle;
    if (this.puzzleBuilt || !process || !puzzle || !this.coinBody) return;
    const body = this.coinBody.geometry;
    body.computeBoundingBox();
    puzzle.begin(process, (body.boundingBox.max.z - body.boundingBox.min.z) * process.disc.r);
    while (puzzle.step()) if (ahead) { afterLoader(() => this.buildPuzzle(true), 'puzzle'); return; }
    this.puzzleBuilt = true;
  }

  /* ----- after the process: the ring -------------------------------- */

  /**
   * The coin, after the about's pinned screen, becoming a ring (Band) with the band of words threaded through it
   * (moreTransition has the choreography; components/about: `about.more`, `{ top, height, vh, spot, band, engraving }`:
   * its pinned screen's place on the page, and on it the ring's place and size, `{ x, y, r }`, and the band of words'
   * box, `{ top, bottom, left, right }`, px; and what is engraved round it). All of it with the scroll:
   *
   *   toss     the coin tossed down out of the process (the puzzle shut into it again: stepProcess) to the middle of the
   *            new screen, end over end, the reader's words going over with it: it comes up plain;
   *   cut      the plain coin, swapped for the ring's first shape (face on, they are the same), its middle cut out by
   *            the puzzle's blade; its rim opening round it and deepening into a band as it tips into its lean (BAND_POSE);
   *   core     the middle, a coin of its own, spun inside the ring until it lies flat, edge on: a line;
   *   engrave  the words written round the ring, glowing, and cooling to a cut in the metal; they glow again where it is touched;
   *   thread   the band of words, as the page pulls that line out through the ring, threaded: what of the ring is behind it
   *            seen only faintly through it.
   *
   * After that it turns round its axis as the reader scrolls, and goes with the screen once it scrolls on. Returns
   * whether to draw.
   */
  stepBand(scroll) {
    const about = this.about, more = about?.more, band = this.band;
    if (!more || !band) return false;
    const vh = more.vh, m = (scroll - more.top) / vh;
    const off = clamp(scroll, more.top, more.top + more.height - vh) - scroll;
    const R = more.spot.r / BAND.outer;
    let x0 = more.spot.x, y0 = more.spot.y + off;
    const faces = this.faces;
    // Past its screen, the ring goes on to the contact, shutting into the coin (joinTransition); from there it is the
    // contact's (stepContact). With less motion it scrolls away with its screen, and the coin is in its place.
    const past = m - (more.height - more.vh) / vh;
    this.joined = reducedMotion ? (past > 0 ? 1 : 0) : clamp(past, 0, 1);
    this.joinedOn = reducedMotion ? 1.1 : clamp(past, 0, 1.1);
    const joining = this.joined > 0 && !reducedMotion && Boolean(this.contact);
    if (past > 0) this.coin.visible = false;
    if (m <= -1 || (joining ? this.joined >= JOIN.LOCK : y0 < -R * 2.4)) {
      const was = this.bandOn;
      this.bandOn = false;
      if (band.group.visible) band.hide();
      if (was && m > -1) this.coin.visible = false;
      return was;
    }
    this.bandOn = true;
    const t = moreTransition(m, reducedMotion);
    if (t.cut <= 0) {
      // The coin itself: tossed down to the middle of the screen, then there, face on and plain.
      band.hide();
      // (From its place in the puzzle, scrolling away with the process's screen.)
      const process = this.process;
      const end = process ? process.top + process.height - process.vh : about.top + about.height - about.vh;
      const from = process ? process.disc : about.piece;
      const fromY = from.y + (end - scroll);
      const e = t.arrive;
      const x = from.x + (x0 - from.x) * e, y = fromY + (y0 - fromY) * e, r = (from.r + (R - from.r) * e) * (1 + (reducedMotion ? 0 : MORE.TOSS.near * Math.sin(Math.PI * e)));
      this.coin.visible = true;
      this.coin.position.set(x, -y, 0);
      this.coin.scale.setScalar(r);
      const over = this._tossAxis ??= new THREE.Vector3(Math.cos(MORE.TOSS.lean), Math.sin(MORE.TOSS.lean), 0);
      this.coin.quaternion.setFromAxisAngle(over, t.toss);
      this.aligner.rotation.set(0, 0, 0);
      this.ring?.hide();
      // (The reader's words, as the process left them, on the side that is up until it has gone over, and on neither
      // after that. With less motion it is not tossed, and they fade.)
      const up = Math.abs(Math.round(this.spinner.rotation.y / Math.PI)) % 2;
      faces.forEach((face, side) => {
        this.paintFace(face, YOURS);
        face.material.uniforms.uMarkOpacity.value = reducedMotion ? 1 - t.fade : side === up && t.toss < Math.PI ? 1 : 0;
      });
      return true;
    }
    // The ring: punched out of the coin, tipping into its lean, engraved; turning round its axis as the reader goes on.
    this.coin.visible = false;
    this.ring?.hide();
    const j = joining ? joinTransition(this.joined) : null, shape = j ?? { depth: t.tilt, hole: t.hole, engrave: t.engrave, heat: t.heat };
    const place = j && this.joinPlace(this.joined, j.travel), size = place?.r ?? R;
    if (place) { x0 = place.x; y0 = place.y; } else if (j) y0 = more.spot.y;
    const pose = this._bandPose ??= new THREE.Quaternion().setFromEuler(new THREE.Euler(...BAND_POSE.euler, 'YXZ'));
    const turned = this._bandTurned ??= new THREE.Quaternion();
    turned.slerpQuaternions(this._still ??= new THREE.Quaternion(), pose, shape.depth);
    if (j) turned.premultiply((this._tumble ??= new THREE.Quaternion()).setFromAxisAngle((this._tumbleAxis ??= new THREE.Vector3(Math.cos(JOIN.lean), Math.sin(JOIN.lean), 0)), j.tumble));
    const formed = Math.max(0, m - MORE.TILT[1]);
    // The band of words as it is drawn out through the ring: a thread from its middle to the rails, then opening.
    const b = more.band, cy = (b.top + b.bottom) / 2 + off, half = Math.max(1.5, (b.bottom - b.top) / 2 * t.open);
    band.place({
      x: x0, y: y0, r: size, quaternion: turned,
      spin: reducedMotion ? BAND_POSE.spin : BAND_POSE.spin * shape.depth + formed * vh * BAND.turn + band.turned,
      cut: t.cut, heat: shape.heat, hole: shape.hole, depth: shape.depth, engrave: shape.engrave,
      band: t.thread > 0 && !j ? { top: cy - half, bottom: cy + half, left: x0 - (x0 - b.left) * t.thread, right: x0 + (b.right - x0) * t.thread } : null,
      viewH: this.viewH || window.innerHeight, dpr: this.renderer.getPixelRatio(),
    });
    // Touched, its writing glows there (Band light), once the ring is made and until it leaves for the contact.
    const { hand } = this;
    band.light(hand && this.rayAt(hand.x, hand.y), { finger: hand?.finger, ready: shape.engrave >= 1 && !j, });
    band.placeCore(j?.core ?? t.core, { x: x0, y: j ? y0 : cy, r: size, cut: t.cut, heat: shape.heat, hole: shape.hole, thin: 3 });
    return true;
  }

  /** How far the about's screen has come up at this scroll: 0 its top still below the screen, 1 pinned (and on). */
  aboutEnterAt(scroll) {
    const about = this.about;
    return about ? clamp(1 - (about.top - scroll) / about.vh, 0, 1) : 0;
  }

  /** Tell components/about what the page shows (aboutTransition), when that changes. */
  reportAbout(state) {
    // (How far through the five years finer than the rest: the page sets its words and the coin's trail by it.)
    const key = [state.enter, state.title, state.lede, state.card, state.line, state.lineIn, state.lineOut, state.stopOn, state.pop ?? 0]
      .map(value => value.toFixed(4)).join('|') + '|' + state.along.toFixed(5);
    if (key === this.aboutKey) return;
    this.aboutKey = key;
    this.about.onTransition?.(state);
  }

  /**
   * The coin in the about, this frame, on top of where the journey has put it
   * (aboutTransition has the choreography, all of it a function of the scroll):
   *
   *   jump    off the rope where it stood (which is scrolling away with the
   *           work), tossed end over end in an arc into the middle of the
   *           about's screen as that comes up, growing as it comes;
   *   card    there, turning over to the portrait, swaying a little and
   *           leaning toward the pointer;
   *   line    over to its place in the five years, tipping back and leaning
   *           as it goes, a wheel seen from the side (WHEEL); there it
   *           holds still, and the mark on its face melts from each stop's
   *           tool into the next's;
   *   toProcess on to the process: straightening up out of the wheel, face on,
   *           across to its place in the middle of the room and down to its
   *           size there, its mark fading off and its face starting to say how a
   *           project goes (coinSays).
   *
   * Before the about it does nothing but note where the coin stands on the
   * rope, for the jump to leave from. Returns whether to draw.
   */
  stepAbout(dt, scroll) {
    const about = this.about, coin = this.coin;
    if (!about || (this.hop.phase === 'rope' && !this.hopDue())) {
      // On the rope (on the pinned work's screen, without the pin): where it will jump from.
      // (On its feet there: not where a toss has it in the air.)
      if (coin.visible) this.aboutFrom = this.work?.rope && this.ropeLine() && (this.tour || this.seat) ? this.ropeStand()
        : { x: coin.position.x, y: -coin.position.y - (this.work ? this.pinOffset(scroll) : 0), r: coin.scale.x, c: this.walk.c };
      if (!this.aboutOn) return false;
      this.aboutOn = false;
      this.aboutCame = this.aboutTurned = this.hopMarks = null;
      if (!this.tour) this.faces.forEach(mesh => { mesh.rotation.z = 0; });
      this.ring?.hide();
      this.stepEchoes(null);
      this.ringOpen = 0;
      this.cardClock = 0;
      this.reportAbout(aboutTransition(-1, about?.stops ?? 1, reducedMotion));
      return true;
    }
    this.aboutOn = true;
    const vh = about.vh, n = about.stops;
    const q = clamp((scroll - about.top) / vh, 0, (about.height - vh) / vh) + this.aboutEnter - 1;
    const state = aboutTransition(q, n, reducedMotion);
    const { card, line } = about;
    // (Still down on the card as its screen begins to go back down the page: it is on the card until the hop takes it.)
    if (state.seg === 'jump' && this.hop.phase === 'card') Object.assign(state, { seg: 'card', e: 0 });
    // Its place on the card still below the screen: it waits for it at the foot of the screen (HOP peek).
    const foot = vh - card.r * HOP.peek, waits = q < 0 && card.y - q * vh > foot;
    // Down on the card, it turns over to him by itself (CARD_TURN), so his sides, the ring and the words under it all
    // come without another scroll.
    this.cardClock = this.hop.phase !== 'card' || waits ? 0 : state.seg === 'card' ? this.cardClock + dt : this.cardClock;
    if (state.seg === 'card') {
      const turn = reducedMotion ? (this.cardClock > 0 ? 1 : 0) : smootherStep(clamp((this.cardClock - CARD_TURN.wait) / CARD_TURN.time, 0, 1));
      state.flips = Math.max(state.flips, turn);
    }
    // The reviews' ring: worn into being as the coin comes down onto the card (and staying as it turns between his
    // sides and as it goes over to the five years, where it folds with the scroll), worn away again as the coin goes
    // back up to the rope. By the clock, steadily, so it plays the same both ways.
    const coming = this.hop.phase === 'up' && this.hop.t >= HOP.ring && (state.seg === 'jump' || state.seg === 'card');
    const ringWant = !waits && (coming || (this.hop.phase === 'card' && (state.seg === 'card' || state.seg === 'toLine'))) ? 1 : 0;
    this.ringOpen = reducedMotion ? ringWant
      : ringWant ? Math.min(1, this.ringOpen + dt / RING_GO.open) : Math.max(0, this.ringOpen - dt / RING_GO.shut);
    // The card's words, once the ring is nearly there: they pop up (and go before it does).
    state.pop = this.ringOpen >= RING_GO.pop ? 1 : 0;
    state.lede = Math.min(state.lede, state.pop);
    this.reportAbout(state);
    // The about's screen: coming up from below (its top's distance down the screen), pinned (0), or scrolled away.
    const offset = clamp(scroll, about.top, about.top + about.height - vh) - scroll;
    const gone = offset < -vh - about.card.r;
    if (gone) { coin.visible = false; this.ring?.hide(); this.stepEchoes(null); return this.aboutWasGone !== (this.aboutWasGone = true); }
    this.aboutWasGone = false;

    let x, y, r, roll = 0, tipK = 0, leanK = 0;
    const e = state.e;
    // Squashed and stretched (across, and up and down the screen), as a thing with some give in it is.
    let sx = 1, sy = 1, leap = 0;
    this.stepRollJig(dt, q, state.seg === 'toLine' && !reducedMotion);
    if (state.seg === 'jump') {
      // Its place on the card, coming up the screen with it (the hop takes it there: stepHop).
      ({ x, y, r } = card);
      y += offset;
    } else {
      if (state.seg === 'card') ({ x, y, r } = card);
      else if (state.seg === 'toLine') {
        // Rolled over to the five years, a wheel on a track (rollPose), stopped half way rocking where it stands.
        const p = clamp(state.p, 0, 1);
        const mid = reducedMotion ? 0 : Math.sin(Math.PI * p) * (1 - Math.min(1, Math.abs(this.rollJig.a) / ROLL.most * 1.5));
        ({ x, y, r, roll, tipK, leanK } = this.rollPose(p, card, line, vh, Math.sin(performance.now() / 1000 * ROLL.rockRate) * ROLL.rock * mid));
        if (reducedMotion) roll = 0;
      } else if (state.seg === 'line') {
        // A wheel, in its place, holding still but for its mark melting from stop to stop; and while it does, it
        // breathes: swelling and lifting a touch, its face opening to the reader, rocking, and settling again.
        ({ x, y, r } = line);
        tipK = leanK = 1;
        if (!reducedMotion && state.travel > 0) {
          const breath = Math.sin(Math.PI * state.travel);
          r *= 1 + .045 * breath;
          y -= vh * .014 * breath;
          tipK = 1 - .11 * breath;
          roll += .055 * Math.sin(TAU * state.travel) * breath;
        }
      } else {
        // On to the process: straightening up out of the wheel, face on, as it goes across to its place in the middle of
        // the room and shrinks to its size there.
        const to = this.process?.disc ?? line;
        x = mix(line.x, to.x, e);
        y = mix(line.y, to.y, e);
        r = mix(line.r, to.r, e);
        tipK = leanK = 1 - e;
      }
      y += offset;
    }
    if (waits) y = foot;
    // Where the journey has it this frame (the rope's coin apart: the hop has that), should the reader have gone on up
    // past the rope: the hop back ends there instead (stepHop).
    const own = this._own ??= { q: new THREE.Quaternion(), a: new THREE.Vector3() };
    Object.assign(own, { x: coin.position.x, y: -coin.position.y, z: coin.position.z, r: coin.scale.x });
    own.q.copy(coin.quaternion);
    own.a.set(this.aligner.rotation.x, this.aligner.rotation.y, this.aligner.rotation.z);
    // In the air between the rope and the card (or crouched to go): the hop has it.
    // (The ring keeps to that place: the coin comes into it, and leaves it.)
    const place = { x, y, r };
    const hopped = this.stepHop(dt, scroll, place, vh, own), stray = hopped?.stray ?? 0;
    if (hopped) ({ x, y, r, sx, sy, leap } = hopped);
    coin.visible = true;
    coin.position.set(x, -y, own.z * stray);
    coin.scale.set(r * sx, r * sy, r);
    this.aboutPose = { x, y, r };
    // Rolled about its own middle; and through the five years, a wheel seen from the side: tipped, its face turned
    // down to the right towards the reader, and leaning (WHEEL), so its face is an ellipse rising to the right, as
    // the page's words do.
    const zAxis = this._zAxis ??= new THREE.Vector3(0, 0, 1);
    coin.quaternion.setFromAxisAngle(zAxis, roll);
    if (tipK || leanK) {
      const d = Math.PI / 180;
      const lean = this._lean ??= new THREE.Quaternion(), tip = this._tip ??= new THREE.Quaternion();
      lean.setFromAxisAngle(zAxis, WHEEL.lean * d * leanK);
      tip.setFromAxisAngle(this._xAxis ??= new THREE.Vector3(1, 0, 0), WHEEL.tip * d * tipK);
      coin.quaternion.premultiply(tip).premultiply(lean);
    }
    // The reader's: on its way to the five years and there, it turns its face a little toward the pointer, and rolling,
    // it leans into the scroll (ROLL).
    const looking = reducedMotion || hopped ? 0 : state.seg === 'toLine' || state.seg === 'line' ? 1 : state.seg === 'toProcess' ? 1 - e : 0;
    const look = this.aboutLook, follow = 1 - Math.exp(-ROLL.follow * dt);
    for (const axis of ['x', 'y']) {
      const left = looking * clamp((this.pointer[axis] - (axis === 'x' ? x : y)) / (about.vh * .8), -1, 1) - look[axis];
      // (There, once it is as near as can be seen: eased on for ever, it was drawn for ever.)
      look[axis] += Math.abs(left) < 5e-4 ? left : left * follow;
    }
    const jig = this.rollJig.a;
    if (Math.abs(look.x) + Math.abs(look.y) + Math.abs(jig) > 1e-4) {
      const turn = this._lookTurn ??= new THREE.Quaternion(), euler = this._lookEuler ??= new THREE.Euler();
      turn.setFromEuler(euler.set(look.y * ROLL.look, look.x * ROLL.look + jig, -jig * .35));
      coin.quaternion.premultiply(turn);
    }

    // Its faces: the tool the jump off the rope turned up (below), the portrait, each stop's tool, the process. The
    // next comes onto the side facing away, so no face ever changes in view.
    this.aboutCame ??= this.seal.shown ?? COIN_SKILLS[0];
    this.aboutTurned ??= reducedMotion ? this.aboutCame : this.otherTool(this.aboutCame);
    const list = this.aboutList = aboutFaces(this.aboutTurned, PORTRAIT, MINE);
    // The five years' face: the mark of the stop the coin is at, melting into the next's as the reader goes on.
    const stopAt = Math.min(n - 1, state.stop), melt = state.seg === 'line' ? state.melt : 0;
    this.aboutMorph = { from: about.faces[stopAt], to: about.faces[Math.min(n - 1, stopAt + 1)], t: reducedMotion ? Math.round(melt) : melt };
    // On the card, once it has turned over to the portrait, it is the reader's to spin (stepHand): its two sides
    // are the two sides of Saad, his face in code (the engineer) and his face in polygons (the artist).
    const inHand = state.seg === 'card' && state.flips >= 1 - 1e-3 && !hopped;
    this.coinInHand = inHand && state.e < 1;
    // (A tap kept for once it is his to turn lapses if the coin leaves the card first.)
    if (this.hop.phase !== 'card' || state.seg !== 'card') this.coinHand.queued = false;
    // (Turned over to the five years, what is left of the reader's spin runs out with it: it is never a turn more.)
    const spun = this.stepHand(dt, inHand, state.e) * clamp(2 - state.flips, 0, 1);
    let turned = state.flips + spun / Math.PI;
    // Hopping back up to the rope, it turns back from whichever of his sides was up to the tool it came with as it
    // crouches, so it leaves showing that, as it does on the way here.
    const back = this.hop.phase === 'down';
    if (back) {
      // (Whole turns are no turns: only which side is up counts, the portrait at 1 or his other at 2; 0 is the tool.)
      this.backFrom ??= state.flips >= 1 - 1e-3 ? turned - 2 * Math.ceil((turned - 2.5) / 2) : turned;
      Object.assign(this.coinHand, { angle: 0, target: 0, spin: 0, held: false, rest: 0 });
      turned = reducedMotion ? 0
        : this.backFrom * (1 - smootherStep(clamp(this.hop.t / HOP.crouch, 0, 1)));
    } else this.backFrom = null;
    const base = this.flip.angle, at = Math.floor(turned + 1e-6);
    const his = i => (mod(i - 1, 2) === 0 ? PORTRAIT : MESH);
    // (Off the card, his sides until it turns over to the five years, and never past those: what it says in the process is
    // put on it only once it is on its way there, below.)
    const still = state.seg === 'toLine' && state.flips < 1 + 1e-3;
    const face = i => (inHand || still || (back && i >= 1) || (state.seg === 'toLine' && i < 1) ? his(i) : list[clamp(i, state.seg === 'jump' || state.seg === 'card' || hopped ? 0 : 1, 2)]);
    const front = Math.round(base / Math.PI) + at;
    if (hopped && stray && Math.abs(leap) >= .75) {
      // (Making for its place on the way: its faces are the journey's, from as they turn away.)
      this.hopMarks = null;
    } else if (hopped && turned < 1e-3) {
      // Tossed between the rope and the card, it turns up another tool, as a toss on the rope does: over into the
      // about, from the one it stood on the rope showing to another; and back onto the rope, to its tag's own again.
      // It goes end over end once, so its other side is seen on the way: that side takes the tool it is going to
      // (set the other way up, to be seen the right way up), and then, turned away in its turn, so does the first.
      const back = this.hop.heading === 'rope', to = back ? this.aboutCame : this.aboutTurned;
      const marks = this.hopMarks ??= [back ? this.aboutTurned : this.aboutCame, to];
      marks[Math.cos(TAU * ABOUT_COIN.turns * leap) > 0 ? 1 : 0] = to;
      marks.forEach((tool, side) => {
        const mesh = this.faces[mod(front + side, 2)];
        this.paintFace(mesh, tool);
        mesh.rotation.z = side ? Math.PI : 0;
      });
    } else {
      this.hopMarks = null;
      this.faces.forEach(mesh => { mesh.rotation.z = 0; });
      this.paintFace(this.faces[mod(front, 2)], face(at));
      this.paintFace(this.faces[mod(front + 1, 2)], !back && (state.seg === 'jump' || hopped) ? face(at) : face(at + 1));
    }
    this.faces.forEach(side => {
      side.material.uniforms.uMarkOpacity.value = 1;
    });
    this.spinner.rotation.y = base + Math.PI * turned;
    // On to the process: the last stop's mark fades off its face, and then it starts saying how a project goes. (Once
    // it has arrived, the process has what it says: stepProcess.)
    if (state.markOut > 0 && state.p < 1) {
      const u = this.faces[mod(front, 2)].material.uniforms, says = wordTurn(state.m, reducedMotion);
      u.uMarkOpacity.value = says ? 1 : 1 - state.markOut;
      if (says) {
        u.uMode.value = 0;
        // (Once the process has the coin, it is the one to ask: the two are not always at the same saying, and the one
        // canvas they share was drawn over and sent to the GPU for each of them, every frame.)
        if (!this.process || scroll < this.process.top) u.uMask.value = this.coinSays(state.m);
        u.uWipe.value = 1;
      }
    }
    this.stepAscii(dt, inHand, card);
    // Which of his sides is up (null off the card), for the words under it to follow.
    const up = inHand ? face(Math.round(turned)) : null;
    if (up !== this.sideUp) { this.sideUp = up; about.onSide?.(up === PORTRAIT ? 'engineer' : up === MESH ? 'artist' : null); }

    // The reviews' ring round it: opening out from behind it once it has landed on the card and turned over to him, and folding back into
    // it as it leaves (for the five years, or back up to the rope), wherever it is.
    if (this.ring) {
      // (Folding with the scroll over FOLD, the coin held still on the card, so it has gone before the coin moves at all.)
      const leaving = smootherStep(clamp((q - ABOUT_SCROLL.CARD) / (ABOUT_SCROLL.FOLD * RING_GO.done), 0, 1));
      const open = this.ringOpen * (1 - leaving);
      if (open < .001) this.ring.hide();
      else this.ring.place({ ...place, open, dt, dpr: this.renderer.getPixelRatio(), camera: this.camera });
    }

    // Held still on the card: only its leap turns it (nothing moves by itself, nor follows the pointer).
    this.aligner.rotation.set(TAU * ABOUT_COIN.turns * leap + own.a.x * stray, own.a.y * stray, own.a.z * stray);
    // (Making for its place on the way, not the rope: turned as it is there by the time it is.)
    if (stray) coin.quaternion.slerp(own.q, stray);
    // Rolling to the five years, its echoes behind it (stepEchoes: they copy it as it is now, so they come last).
    this.aboutScreenOffset = offset;
    this.stepEchoes(state.seg === 'toLine' && !hopped ? clamp(state.p, 0, 1) : null, card, line, vh);
    return true;
  }

  /**
   * Whether the hop off the rope into the about goes this frame. The reader has scrolled on past the end of the work
   * (`want`, kept until they scroll back up or the about's screen has gone again), and the coin is on its feet at a
   * tag, a moment after landing there: a toss in the air comes down first, so it always leaves from the very spot on
   * the rope it stood at, and (stepHop) comes back down onto that spot. Scrolled all the way in, it goes at once.
   */
  hopDue() {
    const hop = this.hop, enter = this.aboutEnter, moved = this.scrolled ?? 0;
    const to = this.pageBound();
    if (to != null) hop.want = to === 1;
    else if (enter <= 0 || moved < 0) hop.want = false;
    else if (moved > 0 && wheeling() && enter > HOP.wheel[0]) hop.want = true;
    if (enter >= 1) return true;
    const tour = this.tour;
    return Boolean(hop.want && (!tour || (tour.phase === 'stand' && (to === 1 || tour.t >= HOP.settled))));
  }

  /**
   * Where the page is being taken (stepPassage): 1 the about, 0 the work, null nowhere. Held to for a moment past either
   * end of the way: Safari, as its flick is stopped, can say for a frame that the page is back where it set off, and the
   * coin called its jump off and was left on the rope until the page had gone.
   */
  pageBound() {
    const p = this.passage;
    return p?.to ?? (p?.bound && performance.now() < p.bound.until && !pageHeld() && Math.abs(this.aboutEnter - p.bound.to) < PASSAGE.off ? p.bound.to : null);
  }

  /** Whether the rope is there for the coin to stand on: in the copy, with the coin's way (the scroll) as far as it. */
  ropeThere() {
    return Boolean(this.work?.rope && this.ropeLine() && this.k >= TIGHTROPE.from + TIGHTROPE.span * .55 && !this.pose.onBook && this.liftNow() >= 1);
  }

  /** Whether the reader is on the way down into the about, and nearly there (HOP near, coming). */
  nearAbout() {
    const about = this.about, now = performance.now();
    if (!about || !this.engaged) return false;
    if ((this.scrolled ?? 0) > 0) this.hop.downAt = now;
    return now - (this.hop.downAt ?? -Infinity) < HOP.coming && (about.top - window.scrollY) / about.vh < 1 + HOP.near;
  }

  /**
   * The page never rests between the work and the about: the moment the reader lets go of it there (a finger lifted, a
   * flick running out into it, the keys), it goes on by itself to the one or the other, and the coin jumps with it
   * (hopDue, stepHop: `passage.to`, 1 the about, 0 the work). A finger put on it again has it at once.
   */
  stepPassage(scroll, now) {
    const about = this.about, enter = this.aboutEnter, p = this.passage ??= { to: null, side: 0, until: 0, still: 0, seen: [] };
    p.seen.push([now, scroll]);
    while (p.seen.length > 2 && now - p.seen[0][0] > 110) p.seen.shift();
    // (On its way: a frame that says it is back at either end is Safari's, not the page's: pageBound.)
    if (about && this.engaged && p.to != null && carrying() && !pageHeld() && now < p.until - 80) return;
    if (!about || !this.engaged || reducedMotion || enter <= .002 || enter >= .998) {
      if (p.to != null) p.bound = { to: p.to, until: now + PASSAGE.settle };
      if (pageHeld()) p.bound = null;
      Object.assign(p, { to: null, still: now, slow: null, side: enter >= .5 ? 1 : 0 });
      return;
    }
    if (carrying()) return;
    p.to = null;
    if (pageHeld() || wheeling() || this.ropebar?.dragging || (!TOUCH && this.scrolled)) { p.still = now; p.bound = p.slow = null; return; }
    if (!TOUCH && now - p.still < PASSAGE.still) return;
    // Which way: the way it is moving, or, come to rest, the section it is nearer to having left.
    // (An iPhone says nothing of a finger put on a page that is still coasting: all there is to go by is that the page
    // moves. So one only just setting off is left to go on, never taken back to where it was: swiped again and again,
    // the reader was held in the about.)
    const [then, was] = p.seen[0], speed = (scroll - was) / Math.max(16, now - then);
    let to;
    if (Math.abs(speed) > PASSAGE.flick) to = speed > 0 ? 1 : 0;
    else if (p.seen.some(([, y]) => Math.abs(y - scroll) > 1)) {
      p.slow ??= now;
      if (now - p.slow < PASSAGE.slow) return;
      to = speed > 0 ? 1 : 0;
    } else to = (p.side ? 1 - enter : enter) > PASSAGE.far ? 1 - p.side : p.side;
    p.slow = null;
    const time = Math.max(PASSAGE.least, PASSAGE.time * Math.sqrt(to ? 1 - enter : enter));
    carry(to ? about.top : about.top - about.vh, time);
    if (TOUCH && carrying()) stopFlick();
    if (carrying()) Object.assign(p, { to, until: now + time * 1000 });
  }

  /** The hop takes the page with it to `top`, over what is left of it (null: it goes alone). */
  takePage(top) {
    const taken = top != null || this.passage?.to != null;
    this.hop.sure = taken ? 1 : 0;
    this.hop.alone = !taken;
    if (top != null) carry(top, Math.max(.3, (1 - this.hop.t) * HOP.time));
  }

  /** How long this hop takes: as long as the page takes (stepPassage), so the coin lands as its place comes to rest. */
  paceHop() {
    const p = this.passage, left = p?.to != null ? (p.until - performance.now()) / 1000 : HOP.time;
    this.hop.time = clamp(left / Math.max(.2, 1 - this.hop.t), .6, HOP.time);
  }

  /**
   * The hop between the rope and the card (HOP), this frame. It begins the
   * moment the about's screen starts to come up under the work (and the hop
   * back, the moment it has gone again) and runs by the clock from there,
   * whatever the scroll does meanwhile, landing wherever the coin's place
   * (`target`: x, y, r on the screen) is by then. The rope throws it (throwRope)
   * and rings out once it has gone, and goes back to the edge
   * (ropeAway) while the coin is off it. Returns the coin's pose ({ x, y, r,
   * sx, sy, leap }) while the hop has it, or null once it is on the card.
   */
  stepHop(dt, scroll, target, vh, own) {
    const hop = this.hop, enter = this.aboutEnter, was = hop.phase;
    const moved = this.scrolled ?? 0, about = this.about;
    // Which way the page is being taken (stepPassage); or, on a wheel, turned (then the hop takes the page with it).
    const to = this.pageBound(), wheel = !reducedMotion && to == null && wheeling(), turned = wheel || (to == null && carrying()), [on, off] = HOP.wheel;
    // Into the about (scrolling down past the end of the work, or there already), or back out of it (scrolling up
    // off the card, or above it already).
    // (Off the rope only once hopDue says so: stepAbout asks it before coming here.)
    if (was === 'rope' || (was === 'down' && ((enter >= 1 && to !== 0) || to === 1 || (turned && enter > on && moved > 0)))) {
      Object.assign(hop, { phase: 'up', heading: 'card', t: was === 'down' ? Math.max(TRAMPOLINE.press, 1 - hop.t) : 0, launch: null, pressed: null });
      this.paceHop();
      this.takePage(wheel && enter < 1 ? about.top : null);
    } else if ((was === 'up' || was === 'card') && ((enter <= 0 && to !== 1) || to === 0 || (turned && enter < off && moved < 0))) {
      // From where it was last drawn (kept on the screen: its place on the card may be scrolled away below already).
      const last = this.aboutPose ?? target, start = { x: last.x, y: Math.min(last.y, vh - last.r * .6), r: last.r };
      Object.assign(hop, { phase: 'down', heading: 'rope', want: false, t: was === 'up' ? 1 - hop.t : 0, start, launch: null, pressed: null, astray: this.ropeThere() ? 0 : 1 });
      this.paceHop();
      // (Turned back while it was still in the rope: the rope rings out from there.)
      if (this.walk.dip) this.walk.loose = 1;
      this.takePage(wheel && enter > 0 ? about.top - vh : null);
    }
    if (reducedMotion && hop.phase !== 'rope' && hop.phase !== 'card') hop.phase = hop.phase === 'up' ? 'card' : 'rope';
    const { phase } = hop;
    this.ropeAway = phase === 'rope' ? 0 : 1;
    if (phase === 'rope' || phase === 'card') return null;
    hop.t = Math.min(1, hop.t + dt / (hop.time ?? HOP.time));
    // How far it can count on the page getting there with it: wholly, until the reader takes the page back.
    if (!carrying() && hop.t < .97) hop.sure = Math.max(0, (hop.sure ?? 0) - dt / .25);
    // The rope under it at scroll `at` (it goes up the screen with the work), its low point sagging `dip`: the coin
    // sits in the V it makes, on both sides of it (a line y = k|x| touches an ellipse a, b at √(a²k² + b²)).
    // (Going back, its place on the rope as that is now: it may have come into the about without ever standing there.)
    if (phase === 'down' && this.ropeLine()) this.aboutFrom = this.ropeStand();
    const from = this.aboutFrom ?? { ...target, c: .5 };
    const rope = this.ropeLine(), c = clamp(from.c ?? .5, .02, .98), span = rope ? rope.x1 - rope.x0 : 1;
    const seat = (dip, sx = 1, sy = 1, at = scroll) => (rope ? rope.y + dip + this.walk.droop * 4 * c * (1 - c) - ROPE_HALF : from.y + from.r)
      + (this.work ? this.pinOffset(at) : 0) - Math.hypot(from.r * sx * Math.max(0, dip) / (Math.min(c, 1 - c) * span), from.r * sy);
    // Over in its arc (`f` 0 → 1: the flight, then the landing), stretched by its speed, turning end over end,
    // growing (or shrinking) to its size there; landing squashed and standing up again. It makes for where its place
    // will be once the page has got there with it (`home`), coming down onto where that is (`live`); with the page
    // the reader's (`sure` 0), for where it is just now, wherever they have it.
    // (The rope gone off the top already, by a hard flick: no throw to be seen, so no waiting for it.)
    if (phase === 'up' && hop.t < TRAMPOLINE.press && seat(0) < -from.r) hop.t = TRAMPOLINE.press;
    const flight = (a, home, now, f, high = HOP.height * vh) => {
      const air = 1 - HOP.land, k = clamp(f / air, 0, 1), along = mix(k, smootherStep(k), .5);
      const near = 1 - hop.sure * (1 - smootherStep(clamp((k - .7) / .3, 0, 1)));
      const live = { x: mix(home.x, now.x, near), y: mix(home.y, now.y, near), r: now.r };
      const land = f > air ? Math.sin(Math.PI * (f - air) / HOP.land) : 0, fly = Math.sin(Math.PI * k) * (1 - land);
      return {
        x: mix(a.x, live.x, along), y: mix(a.y, live.y, k) - Math.sin(Math.PI * k) * high, r: mix(a.r, live.r, smootherStep(k)),
        sx: (1 - .08 * fly) * (1 + .2 * land), sy: (1 + .16 * fly) * (1 - .24 * land), leap: smootherStep(k),
      };
    };
    const t = hop.t;
    let pose;
    if (phase === 'up') {
      const { press } = TRAMPOLINE, thrown = this.throwRope(dt, t, from.c ?? this.walk.c, from.r);
      if (thrown) {
        // Down into the rope, squashed, and up again with it.
        const sx = 1 + .14 * thrown.squash, sy = 1 - .3 * thrown.squash;
        pose = { x: from.x, y: seat(thrown.dip, sx, sy), r: from.r, sx, sy, leap: 0 };
      } else {
        // Off, from where the rope let go of it.
        hop.launch ??= { x: from.x, y: Math.max(-from.r * 1.5, seat(0)), r: from.r };
        const f = (t - press) / (1 - press);
        // (The page there already, by a link: it only drops in.)
        pose = flight(hop.launch, about.card, target, f, hop.alone ? vh * .04 : undefined);
        // Thrown with the speed the page was taking the rope up at, too, dying away: or the rope, going up with the
        // page, would come up through it. (Never off the top of the screen.)
        const rose = Math.max(0, hop.launch.y - seat(0)) * (1 - smootherStep(clamp(f / TRAMPOLINE.along, 0, 1)));
        const room = Math.max(1, pose.y - pose.r * 1.3);
        pose.y -= room * (1 - Math.exp(-rose / room));
        // (Nor by its own arc, the rope being near the top by then: it eases up to the edge, and hangs in view.)
        const over = pose.y - pose.r * 1.25;
        pose.y += (Math.hypot(over, 40) - over) / 2 * Math.min(1, 6 * f, 6 * (1 - f));
      }
      this.ropeAway = smootherStep(clamp((t - .3) / .4, 0, 1));
      if (t >= 1) hop.phase = 'card';
    } else {
      // Back: a crouch where it is, then over onto the rope (back under it before it lands). With the reader gone on up
      // past the rope meanwhile (`astray`), it makes for where it is on the way instead: over the book, or on it.
      hop.astray = clamp((hop.astray ?? 0) + (this.ropeThere() ? -dt : dt) / .22, 0, 1);
      const a = smootherStep(hop.astray), y = seat(0);
      this.ringRope(dt);
      const live = { x: mix(from.x, own.x, a), y: mix(y, own.y, a), r: mix(from.r, own.r, a) }, home = { x: from.x, y: seat(0, 1, 1, about.top - vh) };
      if (t < HOP.crouch) {
        const k = smootherStep(t / HOP.crouch);
        pose = { ...hop.start, sx: 1 + .12 * k, sy: 1 - .22 * k, leap: 0 };
        pose.y += hop.start.r * .22 * k;
      } else {
        pose = flight(hop.start, home, live, (t - HOP.crouch) / (1 - HOP.crouch));
        pose.leap = -pose.leap;
        pose.stray = a * smootherStep(clamp((t - .5) / .5, 0, 1));
      }
      this.ropeAway = 1 - smootherStep(clamp(t / .5, 0, 1));
      // (Down on the rope, for the tour to take up from, startRope.)
      if (t >= 1) { hop.phase = 'rope'; hop.dropped = true; }
    }
    this.ropebar?.placeLine(scroll);
    return pose;
  }

  /**
   * The coin in the reader's hand on the card (components/about tells the
   * stage what the hand does: coinGrab, coinTurn, coinLet, coinTap). Held, it
   * turns as far as the hand moves; let go, it goes to the face the hand left
   * it for (`target`: his other side, or back as it was), by a spring. Left
   * alone, it turns over by itself every so often (HAND every), from one of his
   * sides to the other, the words under it following; not while the pointer is
   * on it, looking through it at him. Off the card (`inHand` false, or the
   * scroll taking it on: `e` near the card's end), it turns home to the
   * portrait, so what follows begins as it always does. Returns how far it is
   * turned by hand (rad, a whole number of turns once it is home, which is no
   * turn at all).
   */
  stepHand(dt, inHand, e) {
    const hand = this.coinHand;
    if (hand.held && inHand) return hand.angle;
    hand.held = false;
    // (Its own until the ring round it starts to fold away: `e` 1, the end of the card's stretch.)
    const settling = inHand && e < 1;
    // Home to the portrait, off the card (whole turns already made are no turns, and with his other side up it is the one
    // before the portrait, never the one after: that is the five years'); on it, the face it was left for (or the nearest).
    if (!settling) { hand.angle -= Math.ceil((hand.angle - Math.PI / 2) / TAU) * TAU; hand.target = 0; hand.rest = 0; }
    hand.target ??= Math.round(hand.angle / Math.PI) * Math.PI;
    // A tap that came while it was still turning over to him after landing: it goes over now that it is there.
    if (settling && hand.queued) { hand.queued = false; this.coinTap(); }
    if (settling && !reducedMotion && !hand.over) {
      hand.rest += dt;
      if (hand.rest >= HAND.every) {
        hand.rest = 0;
        hand.target += Math.PI;
        hand.spin += HAND.tap * .6;
      }
    }
    const target = hand.target;
    const [w, z] = HAND.spring, steps = Math.max(1, Math.ceil(dt * 240)), h = dt / steps;
    for (let i = 0; i < steps; i++) {
      hand.spin += (w * w * (target - hand.angle) - 2 * z * w * hand.spin) * h;
      hand.angle += hand.spin * h;
    }
    if (Math.abs(target - hand.angle) < 1e-4 && Math.abs(hand.spin) < 1e-3) {
      hand.spin = 0;
      hand.angle = target;
      // Settled on the portrait: a whole number of turns is no turn (on a tool, the turns say which tool, so they stay).
      if (Math.abs(mod(target + Math.PI, TAU) - Math.PI) < 1e-6) hand.angle = hand.target = 0;
    }
    return hand.angle;
  }

  /**
   * The coin rolling from the card to the five years, `p` (0 → 1) of the way (ROLL): where it is (screen px), its
   * radius, how far it has turned as it rolls (rad), and how far it has tipped and leant into the wheel (0 → 1).
   * Down into a dip and up into its place, speeding up into the dip and slowing out of it, a little past its place and
   * rocking back; growing as it comes nearer; turning as it rolls, a whole number of turns by the time it is there, so
   * it is upright in its place; a little tipped back as it rolls, then lying back into the wheel, wobbling as it
   * settles. `nudge` px along its track (rocking where it stands).
   */
  rollPose(p, card, line, vh, nudge = 0) {
    const curve = (a, b, c, t) => ({ x: (1 - t) ** 2 * a.x + 2 * (1 - t) * t * b.x + t * t * c.x, y: (1 - t) ** 2 * a.y + 2 * (1 - t) * t * b.y + t * t * c.y });
    if (reducedMotion) {
      const e = smootherStep(p);
      return { x: mix(card.x, line.x, e), y: mix(card.y, line.y, e), r: mix(card.r, line.r, e), roll: 0, tipK: e, leanK: e };
    }
    const rocking = clamp((p - .5) / .5, 0, 1);
    const along = smootherStep(clamp(p / .7, 0, 1)) + ROLL.past * Math.sin(TAU * rocking) * (1 - rocking) ** 2;
    const dip = { x: mix(card.x, line.x, .5), y: Math.max(card.y, line.y) + vh * ROLL.dip };
    let { x, y } = curve(card, dip, line, along);
    x += nudge;
    const r = mix(card.r, line.r, smootherStep(clamp(p / .7, 0, 1)));
    const span = Math.max(Math.abs(line.x - card.x), card.r * 2);
    const at = -(x - card.x) / span * TAU * ROLL.turns, end = -(line.x - card.x) / span * TAU * ROLL.turns;
    const roll = at - (end - Math.round(end / TAU) * TAU) * smootherStep(p);
    const lie = clamp((p - ROLL.lie) / (1 - ROLL.lie), 0, 1);
    const rolling = ROLL.tilt * Math.sin(Math.PI * Math.min(1, p / ROLL.lie) / 2);
    // (The tip only just swinging past, so it never goes over onto its edge; the lean more.)
    const wobble = (u, swing, damp) => (u <= 0 ? 0 : u >= 1 ? 1 : 1 - Math.exp(-damp * u) * Math.cos(swing * u) * (1 - u ** 6));
    return { x, y, r, roll, tipK: mix(rolling, 1, wobble(lie, ROLL.tipWobble, 7)), leanK: wobble(lie, ROLL.wobble, 4.5) };
  }

  /**
   * The coin's echoes as it rolls to the five years (ECHO). `p` null: none. They live in a scene of their own
   * (echoScene), drawn before the coin, back to front (render).
   */
  stepEchoes(p, card, line, vh) {
    this.echoesOut = 0;
    if (p === null || reducedMotion || !this.coin.visible) {
      this.echoes?.forEach(echo => { echo.visible = false; });
      return;
    }
    if (!this.echoes) {
      this.echoScene = new THREE.Scene();
      this.echoes = Array.from({ length: ECHO.count }, () => {
        const echo = this.coin.clone(true);
        echo.visible = false;
        this.echoScene.add(echo);
        return echo;
      });
    }
    const [o0, o1, o2, o3] = ECHO.out;
    const out = smootherStep(clamp((p - o0) / (o1 - o0), 0, 1)) * (1 - smootherStep(clamp((p - o2) / (o3 - o2), 0, 1)));
    // Where they go: back along its track from where it is, one each time it has come `space` of its width further.
    const head = this.aboutPose, offset = this.aboutScreenOffset;
    const spots = [];
    if (out > .01) {
      let last = { x: head.x, y: head.y - offset };
      for (let at = p - ECHO.step; at > 0 && spots.length < ECHO.count; at -= ECHO.step) {
        const pose = this.rollPose(at, card, line, vh);
        if (Math.hypot(pose.x - last.x, pose.y - last.y) >= ECHO.space * 2 * pose.r * out) {
          spots.push(pose);
          last = pose;
        }
      }
    }
    // (The copies' insides as the coin's own this frame: its flip, its faces' marks.)
    const sources = [];
    this.coin.traverse(node => sources.push(node));
    this.echoes.forEach((echo, i) => {
      const pose = spots[i];
      if (!pose) { echo.visible = false; return; }
      echo.visible = true;
      let n = 0;
      echo.traverse(node => {
        const from = sources[n++];
        if (!from || node === echo) return;
        node.position.copy(from.position);
        node.quaternion.copy(from.quaternion);
        node.scale.copy(from.scale);
        node.visible = from.visible;
        if (from.material) node.material = from.material;
      });
      echo.position.set(pose.x, -(pose.y + offset), 0);
      echo.scale.setScalar(pose.r * ECHO.shrink ** (i + 1));
      // (Turned as the coin is now, so the stack keeps together, a pill of coins, when it goes edge-on.)
      echo.quaternion.copy(this.coin.quaternion);
    });
    this.echoesOut = spots.length;
  }

  /**
   * The coin's lean into the scroll as it rolls to the five years (ROLL): a spring pulled toward how fast the scroll
   * goes (`on`), so it leans into it and, when the scroll stops, swings back upright past and back.
   */
  stepRollJig(dt, q, on) {
    const jig = this.rollJig;
    const speed = jig.q === null || dt <= 0 ? 0 : (q - jig.q) / dt;
    jig.q = q;
    const want = on ? clamp(speed * ROLL.lean, -ROLL.most, ROLL.most) : 0;
    const [w, z] = ROLL.jig, steps = Math.max(1, Math.ceil(dt * 240)), h = dt / steps;
    for (let i = 0; i < steps; i++) {
      jig.v += (w * w * (want - jig.a) - 2 * z * w * jig.v) * h;
      jig.a += jig.v * h;
    }
    if (!on && Math.abs(jig.a) < 1e-4 && Math.abs(jig.v) < 1e-4) jig.a = jig.v = 0;
  }

  /** components/about: the hand takes hold of the coin on the card (on the face it was on, or on its way to). */
  coinGrab() {
    const hand = this.coinHand;
    hand.from = hand.target ?? Math.round(hand.angle / Math.PI) * Math.PI;
    Object.assign(hand, { held: true, spin: 0 });
    this.renderUntil = performance.now() + 100;
  }

  /** The hand has moved `px` across it, holding it: it turns with it, as far as a little past his other side. */
  coinTurn(px) {
    const hand = this.coinHand;
    if (!hand.held) return;
    const most = HAND.most * Math.PI;
    hand.angle = hand.from + clamp(hand.angle + px * HAND.perPx - hand.from, -most, most);
    this.renderUntil = performance.now() + 100;
  }

  /**
   * Let go, the hand moving at `pxPerSecond`: turned far enough, or flicked, it goes over to his other side, the
   * way it was going, once (never spinning on round to the side it began on); else back as it was.
   */
  coinLet(pxPerSecond) {
    const hand = this.coinHand;
    if (!hand.held) return;
    hand.held = false;
    const moved = hand.angle - hand.from, spin = clamp(pxPerSecond * HAND.perPx, -HAND.fastest, HAND.fastest);
    const way = Math.abs(moved) > HAND.flip ? Math.sign(moved) : Math.abs(spin) > HAND.flick ? Math.sign(spin) : 0;
    hand.target = hand.from + way * Math.PI;
    hand.spin = way && Math.sign(spin) !== way ? 0 : spin;
    hand.rest = HAND.every - HAND.after;
  }

  /** The pointer over the coin on the card (`at`), or not (null): while it is, the coin waits to turn over by itself. */
  coinPoint(at) {
    this.coinHand.over = Boolean(at);
  }

  /** components/about: how far below the foot of a coin of radius `r` on the card the ring of reviews reaches (px). */
  ringBelow(r) {
    if (!this.ring || !this.camera) return 0;
    // (The screen's width as it is now: the page may measure on a resize before the stage has had it.)
    this.ring.setView(window.innerWidth, viewHeight());
    return this.ring.below(r, this.camera);
  }

  /** components/about: how far across the ring of reviews may reach either side of the coin's middle (px). */
  setRingRoom(half) {
    this.ringRoom = half;
    if (this.ring) this.ring.room = half;
  }

  /** components/about: how far above the top of a coin of radius `r` on the card the ring of reviews reaches (px). */
  ringAbove(r) {
    if (!this.ring || !this.camera) return 0;
    // (The screen's width as it is now: the page may measure on a resize before the stage has had it.)
    this.ring.setView(window.innerWidth, viewHeight());
    return this.ring.above(r, this.camera);
  }

  /** components/about: whether the ring of reviews round the coin is under the pointer (screen px), to take hold of. */
  ringAt(x, y) {
    return Boolean(this.ring?.at({ x, y }, this.camera));
  }

  /** components/about: the ring taken hold of, dragged `px` across the screen, and let go moving at `pxPerSecond`. */
  ringGrab() { this.ring?.grab(); this.renderUntil = performance.now() + 100; }

  ringDrag(px) { this.ring?.drag(px); this.renderUntil = performance.now() + 100; }

  ringLet(pxPerSecond) { this.ring?.release(pxPerSecond); this.renderUntil = performance.now() + 1500; }

  /** components/about: the pointer resting on the ring (a pane under it), or not: it eases to a stop to be read. */
  ringPoint(on) { this.ring?.point(on); }

  /** components/about RingHold: whether the ring with the writing is under the pointer (screen px), to take hold of. */
  bandAt(x, y) {
    return Boolean(this.bandOn && this.band?.ready && this.band.touched(this.rayAt(x, y), 4) != null);
  }

  /** components/about RingHold: it is taken hold of, `at` a point on it (null, beside it), dragged (px), and let go (or taken away). */
  bandGrab(at) { this.band?.grab(at && this.rayAt(at.x, at.y)); }

  bandDrag(dx, dy) { this.band?.drag(dx, dy); }

  bandLet(stopped) { this.band?.release(stopped || reducedMotion); }

  /** A tap on the coin: it turns over to his other side (a flick, settled there by stepHand). */
  coinTap() {
    const hand = this.coinHand;
    hand.held = false;
    // (Tapped before it is the reader's to turn, still turning over to him after landing: kept for then, stepHand.)
    if (!this.coinInHand) { hand.queued = true; return; }
    hand.target = (hand.target ?? Math.round(hand.angle / Math.PI) * Math.PI) + Math.PI;
    hand.spin = HAND.tap;
    hand.rest = HAND.every - HAND.after;
  }

  /**
   * The faces' live part, this frame: the clock (the melting marks run on it), and how many characters across his
   * face in code is, for the coin's size on the card (about 5px a character: fine, so the characters are a texture
   * in his picture and never hide it).
   */
  stepAscii(dt, inHand, card) {
    const now = performance.now(), cells = clamp(Math.round(card.r * 2 / 5), 44, 90);
    for (const face of this.faces) {
      const u = face.material.uniforms;
      // (The clock is only seen while one mark is melting into another, morphed(): stopped, the coin at rest is a still picture.)
      if (u.uMode.value === 3 && u.uMorph.value > 0 && u.uMorph.value < 1) u.uTime.value = now / 1000;
      u.uCells.value = cells;
    }
  }

  /* ----- the loop ---------------------------------------------------- */

  /**
   * Put the drawing away while something covers the whole screen (components/work PageViewer): both canvases
   * (this one and the hero's) shrink to a pixel, freeing their drawing buffers, and nothing is drawn, so a phone has
   * the memory for what is on top; brought back as they were when it is gone.
   */
  suspend(on) {
    if (!this.renderer || Boolean(on) === Boolean(this.suspended)) return;
    this.suspended = Boolean(on);
    const hero = this.hero;
    if (hero) hero.suspended = this.suspended;
    document.documentElement.classList.toggle('is-suspended', this.suspended);
    if (on) {
      this.renderer.setSize(1, 1, false);
      hero?.renderer?.setSize(1, 1, false);
      return;
    }
    this.viewW = null;
    this.handleResize();
    hero?.handleResize?.();
    this.renderUntil = performance.now() + 200;
  }

  tick(time, deltaMs) {
    if (!this.renderer || document.hidden || this.suspended) return;
    const dt = Math.min(deltaMs, 40) / 1000;
    const scroll = window.scrollY, vh = this.viewH;
    const now = performance.now();
    let need = scroll !== this.lastScroll || now < this.renderUntil;
    /** Which way the page moved since the last frame (px). */
    this.scrolled = scroll - (this.lastScroll ?? scroll);
    this.lastScroll = scroll;
    // The work leaving the screen, in this very frame, with what is drawn over it (components/journey LEAVING).
    if (this.work) this.work.onLeave?.(Math.max(0, -this.pinOffset(scroll)));
    // And the about's screen coming up under it (components/about ARRIVING).
    if (this.about) this.about.onArrive?.(clamp(this.about.top - scroll, 0, this.about.vh));
    const ready = this.work && this.hero && this.heroRest;
    // How far the about's screen has come up under the work (the coin jumps off the rope into it).
    this.aboutEnter = this.engaged ? this.aboutEnterAt(scroll) : 0;
    this.stepPassage(scroll, now);

    // How far the scroll rope has come into the project's copy as the tightrope (RopeScrollbar reads it).
    if (this.work) {
      // (On the book's way, gateK: held back with it while it is held shut.)
      const t = clamp((this.k - TIGHTROPE.from) / TIGHTROPE.span, 0, 1);
      // Once the coin has jumped off it into the about, the rope goes back to the edge: the scrollbar again. Only as
      // its lane goes off the top of the screen, though: until then it stays tied to its posts, which are the page's
      // and are still there to be seen.
      const away = Math.min(this.ropeAway ?? 0, this.laneGone(scroll));
      const tight = (this.work.rope && this.engaged ? (reducedMotion ? (t > 0 ? 1 : 0) : t) : 0) * (1 - away);
      if (tight !== this.tightrope) need = true;
      this.tightrope = tight;
    }
    if (this.stepRopeLine(dt)) need = true;
    // First the rope leaves the word and becomes the scrollbar.
    if (this.work && this.hero && this.ropebar) {
      const ropeProgress = (scroll - this.work.top) / (SCROLL.ROPE * vh);
      if (this.ropebar.update(ropeProgress)) need = true;
      // The hat with it.
      this.hero.props?.setHatAway(ropeProgress);
    }

    if (ready) {
      const s = scroll - this.work.top - SCROLL.ROPE * vh;
      if (!this.engaged && s > SCROLL.START) this.engage();
      else if (this.engaged && s <= SCROLL.START) { this.disengage(); need = true; }
    } else if (this.engaged) {
      this.disengage();
      need = true;
    }
    if (!this.engaged) {
      if (need) this.render();
      return;
    }

    const { k: kTarget } = this.progress(scroll, vh);
    const dot = this.dot;
    if (this.stepDot(dt, kTarget, scroll, vh)) need = true;

    // Pointer access follows the visible section; opacity is scrubbed separately.
    this.setPhase(this.pose.lens < .999 ? 'hero' : 'work');
    this.setRevealed(this.shown.details > .98);

    // The light at the reader's pointer, held a little in front of the screen, for the covers and the stickers to catch.
    this.book?.shared.uCursor.value.set(this.pointer.x, -this.pointer.y, this.distance * .35);
    if (this.stepBook(dt, scroll)) need = true;
    // Whether the shut book can be picked up now: the journey turns its hold on and off (Work.css .work__hold).
    const holdable = this.canHold();
    if (holdable !== this.holdable) { this.holdable = holdable; this.work.onHoldable?.(holdable); }
    if (this.sealGliding) need = true;

    const selected = this.active;
    this.coin.visible = true;
    this.coin.position.set(dot.x, -dot.y, dot.z);
    this.coin.scale.setScalar(dot.r);
    // The row of tools (the coin is its first).
    if (this.stepRow(dt)) need = true;
    const rowState = this.rowState;
    const offset = this.pinOffset(scroll);
    this.row.coins.forEach((coin, n) => {
      const state = this.k >= 1 ? rowState[n + 1] : null;
      // (Not with the rope in the copy: there the one coin balances on it and turns to each tool in turn.)
      coin.group.visible = Boolean(state && state.size > .001 && !this.work?.rope);
      if (!coin.group.visible) return;
      // Behind the first until they have come out from it.
      coin.group.position.set(state.x, -(state.y + offset), -8 - 2 * n);
      coin.group.scale.setScalar(state.r * state.size);
      coin.spinner.rotation.y = state.turn;
      coin.faces[0].material.uniforms.uMask.value = this.maskFor(state.front);
      coin.faces[1].material.uniforms.uMask.value = this.maskFor(state.back);
    });
    // One coin. On the way down it carries the dot's own turn on by
    // TRAVEL_FLIPS half-turns, scrubbed by the scroll: the hero's next skill
    // passes, and it lands on the project on show's first tool. In the work it
    // turns through that project's tools (with none on show, the skills).
    // Either side only takes a new mark while it faces away, so no mark ever
    // changes in view.
    const turn = this.turn, seal = this.seal;
    const wrap = (i, n) => ((i % n) + n) % n;
    let flipTarget;
    /** The coin is on the rope this frame (its tour has its faces). */
    let onRope = false;
    const sides = [];
    // Off the rope (scrolled back toward the book, or jumping into the about), its tour is over.
    if (this.tour && !this.balancing()) this.leaveRope();
    // (Back on the book, it has no place on the rope to go back to: it lands at the first tag again.)
    if (this.k < OPEN.at) this.seat = null;
    if (this.k < 1) {
      flipTarget = turn.start + (turn.land - turn.start) * this.pose.yaw / Math.PI;
      // Still on the i, the dot shows the skills (SkillCoin, skillSpin.js), whatever project the stage has on show
      // (`active` is 0 from the first mount, so it is never "none"). The coin keeps that sequence and lands on the
      // skill the dot was showing, so its marks match the hero's, with no repeat where it lands.
      const landing = Math.round(turn.land / Math.PI);
      const skill = i => COIN_SKILLS[wrap(i, COIN_SKILLS.length)];
      seal.shown = skill(landing);
      Object.assign(seal, { project: -1, index: wrap(landing, COIN_SKILLS.length), hold: 0, turns: 0, progress: 0, flip: null });
      const n = Math.floor(flipTarget / Math.PI + 1e-6);
      sides[wrap(n, 2)] = skill(n);
      sides[wrap(n + 1, 2)] = skill(n + 1);
      // Sticking to the cover it turns over to its other face, the monogram (it has landed on its face by then).
      if (this.pose.onBook) sides[1 - wrap(landing, 2)] = MONOGRAM;
    } else {
      // Off the i it faces the reader, the first of the row: it turns over only with the row, to a new project's first tool.
      const state = rowState[0];
      // On the rope it is tossed to each of the project's tools in turn, by itself.
      const balancing = this.balancing(), roped = Boolean(this.work.rope);
      // With a rope to go to it does not turn with the row: it shows the tool it left the rope showing (the first
      // of the project's, before it has been on it), and the tour turns it over from there.
      flipTarget = turn.land + (roped ? 0 : state?.turn ?? 0);
      const facing = wrap(Math.round(turn.land / Math.PI), 2);
      const front = roped ? this.seat?.tool ?? this.coinTools()[0] : state?.front ?? seal.shown;
      sides[facing] = front;
      // Its other face is the monogram while it is on the book (it lands on it and lies monogram up).
      sides[1 - facing] = this.pose.onBook ? MONOGRAM : roped ? front : state?.back ?? seal.shown;
      if (roped || state) seal.shown = front;
      if (state && state.size < 1 && !balancing) this.coin.scale.setScalar(dot.r * Math.max(.001, state.size));
      if (balancing) {
        onRope = true;
        const want = this.tourWant();
        // (With reduced motion nothing is tossed: another project's first tool is simply there.)
        if (reducedMotion && this.tour && this.tour.project !== want.project) { this.leaveRope(); this.seat = null; }
        const tour = this.tour ??= this.startRope(this.seat?.tool ?? this.coinTools()[0]);
        // By the clock, not the frame: the same pace on a slow screen as a fast one.
        const now = performance.now(), line = this.ropeLine();
        const elapsed = reducedMotion ? 0 : Math.min(.25, (now - tour.clock) / 1000);
        tour.clock = now;
        // (Wanted in the about: a toss it is in the middle of is over sooner, HOP hurry.)
        stepTour(tour, elapsed * (this.passage?.to === 1 ? HOP.hurry * 2 : this.hop.want ? HOP.hurry : 1), want, { r: dot.r, span: line.x1 - line.x0, droop: this.walk.droop, weight: TIGHTROPE.weight });
        // Its two sides, as the tour has them: the one it came onto the rope on, and the other.
        sides[tour.base] = tour.marks[0];
        sides[1 - tour.base] = tour.marks[1];
        seal.shown = tourShown(tour);
        need = true;
      }
      const shown = balancing ? this.tour.lit : null;
      if (shown !== this.toolShown) { this.toolShown = shown; this.onTool?.(shown); }
    }
    // On the rope a side only takes a new mark while it is turned away. Off it (the book open, the coin on its way
    // to the rope), a mark changing on the side in view is printed on from the middle out, never swapped. (Not in the
    // about: there its faces are the about's, stepAbout.)
    const inView = wrap(Math.round(flipTarget / Math.PI), 2), printed = !onRope && !this.aboutOn && this.k >= OPEN.at;
    sides.forEach((tool, side) => this.paintFace(this.faces[side], tool, printed && side === inView));
    for (const face of this.faces) {
      const u = face.material.uniforms;
      if (u.uWipe.value < 1) { u.uWipe.value = Math.min(1, u.uWipe.value + dt / WIPE.time); need = true; }
    }
    for (const face of this.faces) face.material.uniforms.uMarkOpacity.value = this.heroSkill ? 1 : this.pose.mark;
    // It leaves at the angle the reader was seeing the dot from, and straightens as it lifts.
    const seen = reducedMotion ? 0 : 1 - smootherStep(clamp(this.k / .45, 0, 1));
    this.aligner.rotation.set(this.pose.pitch + turn.view.pitch * seen, -turn.view.yaw * seen, this.pose.roll);
    // The flip follows the scroll exactly, like everything else.
    if (Math.abs(this.flip.angle - flipTarget) > 1e-5) need = true;
    this.flip.angle = flipTarget;
    this.spinner.rotation.y = this.flip.angle;
    // The coin in its seat, for a sticker laid over it to be stretched over it (a bump in the sticker): its place on
    // the front cover, its radius, and how high its face stands, as far as it has come to rest there.
    if (this.book?.stickers) {
      const { overhang, lip, margin } = MAKE.cover;
      const across = 1 + overhang + lip, half = PAGE_ASPECT / 2 + margin;
      const radius = COVER_STICKER.r * across;
      // In its seat only once it has landed there (not on its way down onto it, nor flicked off as the book opens).
      this.stepEscape();
      this.stepWait(scroll);
      const seated = Boolean(this.pose.onBook && this.pose.stick >= .999 && (this.pose.lift <= .001 || (this.escape?.trapped && !this.escape.free)));
      // Its faces stand faceZ of its radius off its middle, and its middle as far off the board: so its face twice that,
      // over the hair it lies off the board (COVER_LIFT), measured from the board under its middle — it is flat; the
      // board bows (the sticker shader takes that floor over the coin). The sticker lies right on that face, not above it: what keeps it in front of the face, on any screen's depth
      // buffer, is its own layer (a hair, Stickers uLayer) and its polygon offset, stronger than the face's (Stickers).
      // A clearance here showed: tilted, the sticker floated off the coin. Fighting under them, the bump slides with it.
      const face = Math.abs(this.faces[0].position.z) * 2 * radius, slid = this.coinSlide() * radius;
      this.book.stickers.setCoin(COVER_STICKER.u * across - lip + slid * Math.sin(COVER_STICKER.a),
        COVER_STICKER.v * 2 * half - half - slid * Math.cos(COVER_STICKER.a), radius, face + COVER_LIFT, seated);
    }
    // On the book: sticking to the cover, lying on it, flicked off it (placeOnBook).
    if (this.pose.onBook && this.coverPose && this.book.group.visible) {
      this.placeOnBook(dot, scroll);
      need = true;
    } else {
      this.coin.quaternion.identity();
      this.coinSeated = false;
      if (this.balancing()) { this.balance(dt, scroll); need = true; }
    }
    if (!this.balancing() && this.restRope(dt)) need = true;
    // The rope where the coin is now standing on it, and the tags hanging from it with it.
    if (this.ropebar?.placeLine(scroll)) need = true;
    this.reportRope();
    // The faces are drawn pulled toward the camera, so the mark never flickers against the coin; by the slope too
    // (polygonOffsetFactor), except while the coin lies in its seat: seen edge on, that pull grows with the angle
    // and would drag the face out in front of a sticker laid over it. There, a fixed nudge (the units) is enough.
    const factor = this.coinSeated ? 0 : -4;
    for (const face of this.faces) face.material.polygonOffsetFactor = factor;
    // In the about, the coin is its own (stepAbout), whatever the journey made of it above.
    if (this.stepAbout(dt, scroll)) need = true;
    // (The tags with the rope, where the hop has just put it.)
    this.reportRope();
    if (this.easeOver(dt, vh)) need = true;
    // After it, the process: the coin taken apart and put back together (stepProcess).
    if (this.stepProcess(dt, scroll)) need = true;
    // After the process's pinned screen, the coin becomes the ring threaded through the band of words (stepBand).
    if (this.stepBand(scroll)) need = true;
    // Shut again, it is the contact's coin (stepContact), until it is tossed into the hat.
    if (this.stepContact()) need = true;

    if (need) this.renderIfChanged();
    this.keepStill(now, Math.abs(this.scrolled) > 0);
  }
}

/** The one stage. Mounted by components/stage, fed by the hero and the journey. */
export const stage = new DotStage();
// (Development: the stage, for scripts that check what it draws.)
if (import.meta.env.DEV) window.__stage = stage;

// (In development: the stage is one live object the page's sections all hold, so an edit to it, or to anything it
// draws with, reloads the page rather than swapping in a second stage the sections would talk to while the first
// one still draws.)
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload());
