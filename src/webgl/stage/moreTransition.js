import { clamp } from '../../lib/math.js';
import { LITE } from '../../lib/device.js';
const smoother = value => { const t = clamp(value); return t ** 3 * (t * (t * 6 - 15) + 10); };

/**
 * After the process (components/about's last part, DotStage stepBand): the coin becoming a ring, and the band of words
 * threaded through it. One pinned screen, all of it a function of `m`, the way along its scroll in screens: -1 as it
 * comes up under the about, 0 pinned, to MORE_SCREENS. The reader drives it and scrolling back plays it backwards.
 *
 *   TOSS     -1 → 0   the coin, whole again, is tossed down out of the process to the middle of the new screen, end over
 *                     end (`turns`, about an axis leaning `lean`), nearer the reader at the top of it (`near`) and
 *                     growing to the ring's size. The words on it go over with it, and it comes up plain;
 *   CUT               the blade that cut the puzzle runs once round the middle of its face;
 *   CORE              the middle it cut out is a coin of its own: pushed `out` toward the reader and let back in as
 *                     the rim round it opens (HOLE), then spun there as a coin is on a table (`turns`), winding down
 *                     until it lies flat (`falls`, the last of SPIN), only its edge seen: a line, in the accent (LINE);
 *   TILT              meanwhile the rim deepens into a band, tipping back into its lean round it, turning;
 *   ENGRAVE           the words are written round the ring, as if cut, glowing the monogram's gold, then settling;
 *   THREAD            the line is pulled out through the ring to the rails either side,
 *   OPEN              and opens into the band, the ring threaded through it;
 *   ROWS              its rows of words rising into it, one after another (`stagger`), and running with the scroll;
 *   BACK              then a breath, and the band is wound in again: its rows sink, it shuts to the thread, and the thread
 *                     is drawn back into the ring's middle. With it in hand the ring leaves for the contact (JOIN).
 */
export const MORE = {
  fade: [.05, .55], TOSS: { turns: 2, lean: -.42, near: .16 },
  CUT: [0, .22], HOLE: [.2, .42], TILT: [.38, .68], cool: [.24, .5],
  CORE: { out: [.2, .32], back: [.31, .44], far: .5 }, SPIN: { over: [.27, .92], turns: 2.5, falls: .5 }, LINE: [.78, .92],
  ENGRAVE: [.55, .93], THREAD: [.93, 1.2], OPEN: [1.16, 1.4], ROWS: [1.3, 1.6], stagger: .07,
  BACK: { rows: [1.98, 2.16], open: [2.06, 2.24], thread: [2.22, 2.4] },
};
export const MORE_SCREENS = 2.42;
/** From when (screens) the ring is made and can be turned by hand (RingHold), and until when: just before it leaves. */
export const RING_READY = [MORE.ENGRAVE[1] + .02, MORE_SCREENS - .1];

const along = (m, [from, to]) => clamp((m - from) / (to - from));

/**
 * At `m`: each part 0 → 1 (`arrive`, `fade` (the words going, for a reader who asked for less motion), `cut`, `hole`,
 * `tilt`, `engrave`, `thread`, `open`), and `row(i)` for row i's rising; `toss` (rad) how far over the coin is; `heat`,
 * how hot the cut still is; and the `core`, null when there is none of it: how far `out`, `spun` and `fallen` (rad),
 * and how nearly a `line`.
 */
export function moreTransition(m, reduced = false) {
  if (reduced) {
    const on = m >= 0 ? 1 : 0;
    return {
      arrive: clamp(m + 1), fade: m >= -.5 ? 1 : 0, toss: 0, cut: on, heat: 0, hole: on, tilt: on, engrave: on, thread: on, open: on,
      row: () => on, core: null,
    };
  }
  const { TOSS, CORE, SPIN } = MORE, arrive = smoother(m + 1), thread = smoother(along(m, MORE.THREAD)) - smoother(along(m, MORE.BACK.thread));
  // (Spun hard, slowing all the way down, as a coin does; falling only as it slows.)
  const spin = along(m, SPIN.over), slowing = 1 - (1 - spin) ** 2;
  return {
    arrive,
    fade: smoother(along(m + 1, MORE.fade)),
    toss: Math.PI * 2 * TOSS.turns * arrive,
    cut: along(m, MORE.CUT),
    heat: 1 - smoother(along(m, MORE.cool)),
    hole: smoother(along(m, MORE.HOLE)),
    tilt: smoother(along(m, MORE.TILT)),
    engrave: along(m, MORE.ENGRAVE),
    thread,
    open: smoother(along(m, MORE.OPEN)) - smoother(along(m, MORE.BACK.open)),
    row: i => smoother(along(m, [MORE.ROWS[0] + i * MORE.stagger, MORE.ROWS[1] + i * MORE.stagger])) - smoother(along(m, MORE.BACK.rows)),
    // (Gone once the thread is drawn out past it.)
    core: m < 0 || thread > .5 ? null : {
      out: CORE.far * (smoother(along(m, CORE.out)) - smoother(along(m, CORE.back))),
      spun: Math.PI * 2 * SPIN.turns * slowing * smoother(spin * 4),
      fallen: Math.PI / 2 * smoother((spin - (1 - SPIN.falls)) / SPIN.falls),
      line: smoother(along(m, MORE.LINE)),
    },
  };
}

/**
 * On to the contact: the ring closing back into the coin it was cut from, on the one screen the contact's
 * form then comes in on (Contact.css), so there is no scroll between the two.
 * All of it a function of `e`, that screen's scroll, 0 → 1:
 *
 *   travel   from the middle of the screen to the coin's place beside where the form will be;
 *   tumble   the ring going over once, end over end, while its middle, the thread wound back into it, stands up off
 *            its edge and spins the other way inside it: a gyroscope;
 *   depth    the band flattening, its engraving running back out of it;
 *   hole     the flat ring closing in on its middle, the seam between them heating as they meet;
 *   LOCK     shut: from here on it is the medal (Medal), still plain;
 *   weld     the seam cooling, and `strike`, Saad's own mark pressed into the metal as it settles into place;
 *   cut      and, if there is a form to fill in, cut into its pieces, and `out`, they come apart (useCoin puts them back).
 */
export const JOIN = { LOCK: .72, TUMBLE: [0, .7], DEPTH: [.1, .46], HOLE: [.42, .7], ENGRAVE: [0, .34], HEAT: [.5, .7], WELD: [.72, .92], STRIKE: [.74, .9], CUT: [.8, .9], OUT: [.86, LITE ? 1 : 1.06], turns: 3, lean: .5 };
export function joinTransition(e) {
  const t = part => smoother(along(e, part)), stand = t([.04, .5]);
  return {
    travel: smoother(e), tumble: Math.PI * 2 * t(JOIN.TUMBLE), depth: 1 - t(JOIN.DEPTH), hole: 1 - t(JOIN.HOLE), engrave: 1 - along(e, JOIN.ENGRAVE),
    heat: along(e, JOIN.HEAT), weld: 1 - t(JOIN.WELD), strike: along(e, JOIN.STRIKE),
    cut: along(e, JOIN.CUT), out: t(JOIN.OUT),
    core: { out: 0, spun: Math.PI * 2 * JOIN.turns * t([.04, .7]), fallen: Math.PI / 2 * (1 - stand), line: 1 - t([0, .22]) },
  };
}
