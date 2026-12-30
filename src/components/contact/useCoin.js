import { useEffect, useMemo } from 'react';
import gsap from 'gsap';
import { EASE, reducedMotion } from '../../brand/motion.js';
import { stage } from '../../webgl/stage/DotStage.js';
import { scrollToY } from '../../lib/smoothScroll.js';
import { clamp } from '../../lib/math.js';

/**
 * The coin beside the form: the page's one coin, come through the ring and shut again (DotStage stepBand, stepContact).
 * It is the reader's idea, as it was in the process: here it comes apart, into four pieces round Saad's own, and the form
 * makes it whole again.
 *
 *   have     each answer puts a piece back, its edges lit as it goes home; going back a question takes it out again;
 *   lean     it turns a little toward the pointer;
 *   wait     sent: its seams shut for good, whole, it spins until it is heard to have gone;
 *   toss     and is tossed into the hat in the footer, turned over to catch it;
 *   step     from then on it lives in the hat. Scrolling back up brings it out again, over in an arc to its place, all of
 *            it with the scroll (and back in on the way down), so whatever is above finds it where it left it;
 *   fresh    another form: that same coin comes back to its place, from the hat or wherever it is, and comes apart again.
 */
const TAU = Math.PI * 2;
const smoother = v => { const t = clamp(v, 0, 1); return t ** 3 * (t * (t * 6 - 15) + 10); };
const mix = (a, b, t) => a + (b - a) * t;
const PIECES = [0, 1, 2, 3];
const REST = { shown: true, at: null, lift: 0, spin: 0, tiltX: 0, tiltY: 0, open: 0 };
PIECES.forEach(i => { REST[`out${i}`] = 0; REST[`glow${i}`] = 0; });
/** Come apart, for a form to be filled in. */
const APART = { ...REST, open: 1, ...Object.fromEntries(PIECES.map(i => [`out${i}`, 1])) };

/** `homeY()`: the page's scroll (px) with the form in its place. `stillRef`: on a touch screen, a canvas for the coin at rest (DotStage takeStill). */
export function useCoin({ proxyRef, stillRef, hatRef, homeY }) {
  const own = useMemo(() => ({
    pose: { ...APART }, had: 0, tossing: null,
    /** In the hat: how far down the page from its place it was left there (`by`, px). */
    hat: null, was: -1,
  }), []);

  useEffect(() => {
    const { pose } = own;
    const step = () => {
      const hat = hatRef.current;
      if (!own.hat || !hat) return;
      const home = homeY();
      const f = clamp(1 - (window.scrollY - home) / Math.max(1, own.hat.by), 0, 1);
      const pin = proxyRef.current.closest('.contact__pin');
      if (f >= 1 || f <= .02) pin.style.setProperty('--pass', 0);
      if (f >= 1) Object.assign(pose, REST);
      else if (f <= .02) pose.shown = false;
      else {
        const mouth = hat.mouth(), box = proxyRef.current.getBoundingClientRect(), r = box.width / 2, t = smoother(f), vh = window.innerHeight, vw = window.innerWidth;
        // (Out round what is written there; with no room to, that goes quiet as it passes.)
        const arc = Math.sin(Math.PI * t), out = vw > 900 ? Math.min(vw * .31, 460) : 0;
        pin.style.setProperty('--pass', out ? 0 : arc.toFixed(3));
        Object.assign(pose, {
          shown: Boolean(mouth), spin: (1 - t) * TAU, tiltX: (1 - t) * TAU, tiltY: 0,
          at: mouth && {
            x: mix(mouth.x, box.left + r, t) + arc * out, y: mix(mouth.y, box.top + r, t) - arc * vh * .06,
            r: mix(mouth.r * .5, r, t) * clamp((f - .02) / .1, 0, 1),
          },
        });
      }
      // The hat turned over to let it out (or catch it), only as it passes. (Still being put back on from the toss: left to that.)
      if (f !== own.was && !own.tossing) {
        own.was = f;
        hat.tip = Math.sin(Math.PI * clamp(f / .5, 0, 1));
        hat.wake();
      }
    };
    stage.setContact({ proxy: proxyRef.current, still: stillRef.current, pose, step });
    return () => { stage.setContact(null); own.tossing?.kill(); own.weld?.kill(); gsap.killTweensOf(pose); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return useMemo(() => {
    const { pose } = own, still = reducedMotion;
    const go = (vars, duration, ease = EASE.arrive) => gsap.to(pose, { ...vars, duration: still ? 0 : duration, ease, overwrite: 'auto' });
    const api = {
      /** So many of its pieces in place. */
      have(count) {
        const was = own.had;
        own.had = count;
        PIECES.forEach(i => {
          const home = i < count;
          if (home === i < was) return;
          gsap.killTweensOf(pose, `out${i},glow${i}`);
          if (still) { pose[`out${i}`] = home ? 0 : 1; return; }
          if (!home) { gsap.to(pose, { [`out${i}`]: 1, duration: .8, ease: EASE.arrive }); return; }
          // Home, a little hard, and lit where it meets the rest.
          const beat = Math.max(0, i - was) * .12;
          gsap.timeline({ delay: beat })
            .to(pose, { [`out${i}`]: 0, duration: .55, ease: 'power3.in' })
            .to(pose, { [`glow${i}`]: 1, duration: .12, ease: 'none' }, .48)
            .to(pose, { lift: -.035, duration: .1, ease: 'power2.out' }, .55)
            .to(pose, { lift: 0, duration: .7, ease: 'elastic.out(1, .5)' }, .65)
            .to(pose, { [`glow${i}`]: 0, duration: 1.1, ease: 'power2.out' }, .68);
        });
      },
      /** Leaning toward the pointer, `x`, `y` -1 → 1 across the section; nothing, back. */
      lean(x = 0, y = 0) { if (!still && !own.tossing) go({ tiltX: y * .16, tiltY: x * .24 }, .9, 'power2.out'); },
      wait() {
        api.have(4);
        if (still) { pose.open = 0; return; }
        // Every seam lit, and gone.
        PIECES.forEach(i => gsap.killTweensOf(pose, `glow${i}`));
        const all = value => Object.fromEntries(PIECES.map(i => [`glow${i}`, value]));
        own.weld = gsap.timeline()
          .to(pose, { ...all(1), duration: .3, ease: 'power2.out' })
          .to(pose, { ...all(0), duration: .5, ease: 'power2.in' })
          .set(pose, { open: 0 });
        gsap.to(pose, { spin: `+=${TAU}`, duration: 1.1, delay: .35, ease: 'none', repeat: -1 });
      },
      /** It could not go: brought to rest, face up, and its seams open to be changed. */
      settle() {
        own.weld?.kill();
        gsap.killTweensOf(pose, 'spin,glow0,glow1,glow2,glow3');
        PIECES.forEach(i => { pose[`glow${i}`] = 0; });
        pose.open = 1;
        go({ spin: Math.ceil(pose.spin / TAU) * TAU }, 1);
      },
      /** Tossed into the hat; `done` called once it is in, just before the hat goes back on. */
      toss(done) {
        const hat = hatRef.current;
        if (still || !hat?.mouth()) { gsap.killTweensOf(pose); Object.assign(pose, REST); done(); return; }
        const box = proxyRef.current.getBoundingClientRect(), r = box.width / 2;
        const from = { x: box.left + r, y: box.top + r }, vh = window.innerHeight;
        const at = { up: 0, down: 0, r };
        pose.at = { ...from, r };
        own.weld?.kill();
        gsap.killTweensOf(pose);
        Object.assign(pose, { ...REST, at: pose.at, spin: pose.spin, tiltX: pose.tiltX, tiltY: pose.tiltY });
        const under = hat.slot.getBoundingClientRect();
        scrollToY(window.scrollY + under.bottom + 24 - vh, { duration: 1.5, easing: smoother });
        const peak = { x: window.innerWidth / 2, y: Math.max(r * .6 + 116, vh * .2) };
        // (The hat's mouth is found as it goes: the page may still be moving under it.)
        const place = () => {
          const mouth = hat.mouth(), x = mix(from.x, peak.x, at.up), y = mix(from.y, peak.y, at.up);
          pose.at = { x: mix(x, mouth.x, at.down), y: mix(y, mouth.y, at.down * at.down), r: at.r };
        };
        const wake = () => hat.wake();
        const into = () => hat.mouth().r;
        own.tossing = gsap.timeline({ onUpdate: place })
          .to(pose, { spin: `+=${TAU * 1.5}`, tiltY: 0, duration: 1.5, ease: 'power1.out' }, 0)
          .to(at, { up: 1, duration: 1.5, ease: 'power2.out' }, 0)
          .to(at, { r: r * .6, duration: 1.5, ease: 'power1.inOut' }, 0)
          // The hat turned over to catch it, once the page is down to it, so that it is seen to.
          .to(hat, { tip: 1, duration: 1, ease: 'back.out(1.3)', onUpdate: wake }, 1.05)
          // Up, over and down, end over end.
          .to(pose, { tiltX: TAU * 2.25, duration: 1.05, ease: 'none' }, 1.7)
          .to(at, { down: 1, duration: 1.05, ease: 'power1.in' }, 1.7)
          .to(at, { r: () => into() * .5, duration: .9, ease: 'power1.in' }, 1.7)
          .to(at, { r: 0, duration: .15, ease: 'power2.in' }, 2.62)
          // In: the hat gives under it, and is put back on as what came of it is said.
          .add(() => { pose.shown = false; }, 2.77)
          .to(hat, { give: 1, duration: .1, ease: 'power2.out', onUpdate: wake }, 2.75)
          .to(hat, { give: 0, duration: .8, ease: EASE.landTight, onUpdate: wake }, 2.85)
          .add(done, 3.3)
          .to(hat, { tip: 0, duration: 1.2, ease: 'power3.inOut', onUpdate: wake }, 3.45)
          .add(() => { own.tossing = null; own.was = -1; }, 4.66);
      },
      /** It stays in the hat, the page at `y` (px) there (step). */
      keep(y) { if (!still) { own.was = -1; own.hat = { by: y - homeY() }; } },
      /**
       * Wanted back, for another. In the hat, the hat is turned over and the coin comes up out of it, in front of the
       * reader, before anything else moves; then (or from where it stands, over what was said) it goes to its place by
       * the form, the page with it, and comes apart again. `ready` lays the form out, as it sets off. From the moment it
       * is asked for it is out of the hat for good.
       */
      fresh(ready) {
        const hat = hatRef.current, inHat = Boolean(own.hat && !pose.shown && hat?.mouth());
        own.tossing?.kill();
        own.hat = null;
        own.had = 0;
        gsap.killTweensOf(pose);
        if (hat) gsap.killTweensOf(hat);
        proxyRef.current.closest('.contact__pin').style.setProperty('--pass', 0);
        if (still) { Object.assign(pose, APART); ready(); return; }
        const spot = () => { const box = proxyRef.current.getBoundingClientRect(), r = box.width / 2; return { x: box.left + r, y: box.top + r, r }; };
        const wake = () => hat?.wake(), rise = { t: 0 }, way = { t: 0 };
        // Out of the hat: up out of its hollow, to stand over it.
        const up = () => {
          const { t } = rise, mouth = hat.mouth();
          Object.assign(pose, {
            shown: t > 0, spin: -(1 - t) * Math.PI, tiltX: (1 - t) * -.9, tiltY: 0,
            at: { x: mouth.x, y: mouth.y - t * window.innerHeight * .34, r: mouth.r * mix(.3, .62, t) * clamp(t / .1, 0, 1) },
          });
        };
        let from = null;
        const over = () => {
          const { t } = way, to = spot();
          Object.assign(pose, {
            shown: true, spin: mix(from.spin, 0, t), tiltX: mix(from.tiltX, 0, t), tiltY: 0,
            at: { x: mix(from.x, to.x, t), y: mix(from.y, to.y, t) - Math.sin(Math.PI * t) * window.innerHeight * .03, r: mix(from.r, to.r, t) },
          });
        };
        const tl = own.tossing = gsap.timeline();
        if (inHat) {
          tl.to(hat, { tip: 1, duration: .7, ease: 'back.out(1.2)', onUpdate: wake }, 0)
            .to(rise, { t: 1, duration: 1.05, ease: 'power2.out', onUpdate: up }, .4)
            .to(hat, { tip: 0, duration: 1, ease: 'power3.inOut', onUpdate: wake }, 1.25);
        } else if (hat) tl.to(hat, { tip: 0, duration: .5, onUpdate: wake }, 0);
        const off = inHat ? 1.5 : .4;
        tl.add(() => {
          // (Where it is now, had before the form is laid out and its place moves.)
          from = { ...(pose.at ?? spot()), spin: pose.spin, tiltX: pose.tiltX };
          pose.at = { x: from.x, y: from.y, r: from.r };
          ready();
          scrollToY(homeY(), { duration: 1.5, easing: smoother });
        }, off)
          .to(way, { t: 1, duration: 1.3, ease: 'power2.inOut', onUpdate: over }, off + .01)
          .add(() => {
            own.tossing = null;
            // In its place, it is cut, and comes apart: as many as are not already answered.
            Object.assign(pose, { ...REST, open: 1 });
            PIECES.forEach(i => {
              pose[`glow${i}`] = 1;
              gsap.to(pose, { [`glow${i}`]: 0, duration: 1.2, ease: 'power2.out' });
              if (i >= own.had) gsap.to(pose, { [`out${i}`]: 1, duration: .9, delay: .12, ease: EASE.arrive });
            });
          }, off + 1.34);
      },
    };
    return api;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}
