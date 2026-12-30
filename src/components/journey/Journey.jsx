import { useLayoutEffect, useRef } from 'react';
import Hero from '../hero/Hero.jsx';
import Work from '../work/Work.jsx';
import { WORK } from '../../content/site.js';
import { stage, SCROLL } from '../../webgl/stage/DotStage.js';
import { barInset, onScreenResize } from '../../lib/viewport.js';
import { LITE } from '../../lib/device.js';
import './Journey.css';

/** The screens where the lines about the shut book go above and below it, not either side (Work.css, the same query). */
const STACKED = '(max-width: 600px), (max-aspect-ratio: 4/5)';

/**
 * The work leaving the screen. On a touch screen the browser scrolls the page by itself, ahead of any script, and the
 * rope, the coin and the book, which are drawn, come a frame or more after: the rope came off its posts as the page
 * moved. So there the pinned screen stays pinned for one screen more, under the about coming up over it (the section
 * is a screen taller, and gives it back as a negative margin, so nothing after it moves), and the stage takes the work
 * up with the scroll itself (`onLeave`), in the same frame it draws the rope in. With a wheel the page is moved by
 * script already (lib/smoothScroll).
 */
const LEAVING = LITE;

/**
 * The journey: the hero and the work as one pinned scene.
 *
 * The section is tall; the screen inside it is sticky, so the reader scrolls
 * through the section while the screen holds still. The hero and the work
 * share that pinned screen. The stage samples the coin's way,
 * then sends opacity and stagger progress back through onTransition so the
 * copy follows the same scroll position as the WebGL objects.
 */
export default function Journey({ reveal, animateText, onReady }) {
  const rootRef = useRef(null);
  const pinRef = useRef(null);
  const projects = WORK.projects;

  useLayoutEffect(() => {
    const root = rootRef.current;
    const pin = pinRef.current;
    const onPhase = phase => { root.dataset.phase = phase; };
    const onReveal = revealed => { root.classList.toggle('is-revealed', revealed); };
    const heroNode = root.querySelector('.hero');
    const header = root.querySelector('.hero__top');
    // Everything of the hero but its header, which stays on top for the work too.
    const heroBody = [...heroNode.querySelectorAll('.hero__frame > :not(.hero__top)')];
    // The scroll writes these every frame, and a write to an inherited custom property restyles everything under its
    // element (the whole work, for the reveals). So the window is set straight on its elements, and each value goes
    // only when it changes: the reveals as custom properties the work's CSS reads, the window and its rim as styles.
    const workNode = root.querySelector('.work'), rimNode = root.querySelector('.journey__lens');
    const introBlock = root.querySelector('.work__intro');
    // How far the project's details have come in. Written on the project on show alone, and again when another comes round.
    // (On each of its copies: the work sets every project twice, in the lead and in the copy beside the book, and the
    // first found is the lead's; written there alone, the description beside the book never came in.)
    let detailsNow = '0.00000';
    const paintDetails = () => {
      root.querySelectorAll('.work__project[data-active="true"]').forEach(active => setStyles(active, { '--details-reveal': detailsNow }));
    };
    const projectsWatch = new MutationObserver(paintDetails);
    projectsWatch.observe(workNode, { subtree: true, attributes: true, attributeFilter: ['data-active'] });
    const written = new WeakMap();
    const setStyles = (node, styles) => {
      const seen = written.get(node) ?? {};
      written.set(node, seen);
      for (const [name, value] of Object.entries(styles)) {
        if (seen[name] === value) continue;
        seen[name] = value;
        if (name.startsWith('--')) node.style.setProperty(name, value); else node.style[name] = value;
      }
    };
    const setInert = (node, inert) => { if (node.inert !== inert) node.inert = inert; };
    const onTransition = ({ names, details, intro = 0, leave = 0, lens = 0, lensX = 0, lensY = 0, lensR = 0 }) => {
      // Each reveal on the block that reads it, not on the whole work: written there, it restyled 1,300 elements a
      // frame on its way across. (--names-reveal stays on its own elements: Journey.css @property.)
      setStyles(introBlock, { '--intro-reveal': intro.toFixed(5), '--leave-reveal': leave.toFixed(5) });
      root.querySelectorAll('.work__copy, .work__lead').forEach(node => setStyles(node, { '--names-reveal': names.toFixed(5) }));
      detailsNow = details.toFixed(5);
      paintDetails();
      // The window the coin opens (the work is clipped to it), and its hairline, gone as it fills the screen.
      setStyles(workNode, { clipPath: `circle(${lensR.toFixed(1)}px at ${lensX.toFixed(1)}px ${lensY.toFixed(1)}px)` });
      setStyles(rimNode, {
        width: `${(lensR * 2).toFixed(1)}px`, height: `${(lensR * 2).toFixed(1)}px`,
        transform: `translate(${(lensX - lensR).toFixed(1)}px, ${(lensY - lensR).toFixed(1)}px)`,
        opacity: (Math.min(1, lens * 12) * (1 - Math.max(0, (lens - .7) / .3))).toFixed(3),
      });
      // The lines about the shut book, taken away outright once they have moved out (or before they come in), so
      // nothing of them lingers, blurred, over the open book on any browser (Work.css .work__intro).
      const introOn = intro > .001 && leave < .999;
      if (root.dataset.intro !== String(introOn)) root.dataset.intro = introOn;
      heroBody.forEach(node => setInert(node, lens >= .999));
      // The book can be taken in the hand as soon as the work is in view; the copy, once it is there.
      setInert(workNode, lens < .999);
      root.querySelectorAll('.work__copy, .work__lead').forEach(node => setInert(node, details < .5));
    };
    // The shut book as the stage stands it (px, on the pinned screen): its size, and the top of the room it is
    // centred in, for the lines about it to be set round it (Work.css .work__intro).
    const onShut = ({ w, h, top, cy }) => {
      root.style.setProperty('--shut-w', `${w.toFixed(1)}px`);
      root.style.setProperty('--shut-h', `${h.toFixed(1)}px`);
      root.style.setProperty('--shut-top', `${top.toFixed(1)}px`);
      root.style.setProperty('--shut-y', `${cy.toFixed(1)}px`);
    };
    // While the shut book can be picked up, its own hold is on, where it stands (Work.css .work__hold).
    const onHoldable = on => { root.dataset.holdable = on; };
    // How far the work has gone up off the pinned screen (px), where the stage takes it (LEAVING).
    let gone = 0;
    const onLeave = LEAVING ? px => {
      const to = Math.min(px, pin.offsetHeight);
      if (to === gone) return;
      gone = to;
      workNode.style.transform = to ? `translate3d(0, ${-to}px, 0)` : '';
    } : undefined;
    const measure = () => {
      // The work's layout starts below the header (see Work.css).
      const pinBox = pin.getBoundingClientRect();
      root.style.setProperty('--site-header', `${Math.round(header.getBoundingClientRect().bottom - pinBox.top)}px`);
      const box = root.getBoundingClientRect();
      // The book's room and the coin's place, on the pinned screen.
      const room = root.querySelector('.work__stage').getBoundingClientRect();
      // The copy's column slides up as it comes in: where things in it will be once it has.
      const copyNode = root.querySelector('.work__copy');
      const lift = new DOMMatrixReadOnly(getComputedStyle(copyNode).transform).m42;
      // Where the shut book may stand: under the site header. (`stacked`: the lines about it go above and below it,
      // on a narrow or upright screen: Work.css.)
      const stacked = window.matchMedia(STACKED).matches;
      const shutTop = header.getBoundingClientRect().bottom - pinBox.top;
      const work = {
        // How much of the bottom of the pinned screen a phone's address bar can cover, for the shut book to keep clear of.
        shutTop, stacked, onShut, onHoldable, barInset: barInset(),
        stage: { x: room.left + room.width / 2, y: room.top - pinBox.top + gone + room.height / 2, w: room.width, h: room.height },
        // The rope's lane in the project on show (which one: `toolsFor`), where it will be once the copy has come in:
        // the rope runs along its foot, from its left to its right; the coin sits on it (`tools`, its seat).
        toolsFor: Number(root.querySelector('.work__project[data-active="true"]')?.dataset.index ?? -1),
        ...(() => {
          const node = root.querySelector('.work__project[data-active="true"] .work__rope');
          if (!node) return { tools: [], rope: null };
          const r = node.getBoundingClientRect();
          // The coin a size to balance on the rope, with room to lean; the stage stands it on the rope (ropeSeat).
          const y = r.bottom - pinBox.top + gone - lift - 3, radius = r.height * .34;
          const rope = { x0: r.left, x1: r.right, y };
          return { rope, tools: [{ x: r.left + Math.min(r.width / 2, radius * 3.2), y: y - radius - 2, r: radius }] };
        })(),
        top: box.top + window.scrollY,
        // (Less the screen it stays pinned for as the work leaves: LEAVING.)
        height: root.offsetHeight - (LEAVING ? pinBox.height : 0),
        vh: pinBox.height,
        projects,
        onPhase,
        onReveal,
        onTransition,
        onLeave,
      };
      // Asked again on every resize (a phone's address bar coming and going is one): only told when something moved.
      const key = JSON.stringify(work, (name, value) => (typeof value === 'function' || name === 'projects' ? undefined : value));
      if (key === lastKey) return;
      lastKey = key;
      stage.setWork(work);
    };
    let lastKey = null;
    onTransition({ work: 0, names: 0, details: 0, lens: 0 });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    observer.observe(root.querySelector('.work__stage'));
    observer.observe(header);
    const stopResize = onScreenResize(measure);
    // The work tells when its layout has changed (another project on show).
    root.addEventListener('work:layout', measure);
    return () => {
      root.removeEventListener('work:layout', measure);
      observer.disconnect();
      projectsWatch.disconnect();
      stopResize();
    };
  }, [projects]);

  const screens = SCROLL.ROPE + SCROLL.ZOOM + SCROLL.HOLD + SCROLL.SHUT + SCROLL.RECEDE + SCROLL.GAP + SCROLL.FOLD;
  // In the full screen's height (lib/viewport), as the pinned screen and the stage's pacing are.
  const height = `calc(${100 + screens * 100 + (LEAVING ? 100 : 0)}vh + ${SCROLL.START}px)`;

  return (
    <section className="journey" ref={rootRef} style={{ height, marginBottom: LEAVING ? '-100vh' : undefined }} data-phase="hero">
      <div className="journey__pin" ref={pinRef}>
        <Hero reveal={reveal} animateText={animateText} onReady={onReady} />
        <Work />
        <div className="journey__lens" aria-hidden="true" />
      </div>
    </section>
  );
}
