import { useEffect, useRef } from 'react';
import { CONTACT, FOOTER, PERSON } from '../../content/site.js';
import { reducedMotion } from '../../brand/motion.js';
import { sectionLink } from '../../lib/sectionLink.js';
import FooterHatCanvas from './FooterHat.jsx';
import './Footer.css';

const live = list => list.filter(link => link.href);
/** The ribbon's links, in the order that matters: where to hire him, then where to find him, then his address. */
const RIBBON = [
  ...live(PERSON.hire).map(link => ({ ...link, note: FOOTER.ribbon.hire })),
  ...live(PERSON.links).map(link => ({ ...link, note: FOOTER.ribbon[link.label] })),
  { label: 'Email', href: `mailto:${PERSON.email}`, note: FOOTER.ribbon.email, here: true },
];

/**
 * How far the footer has come into view, 0 → 1, written to --foot on it each frame the page scrolls, as
 * the other sections write theirs: everything in it comes in off that one number, in order (Footer.css).
 */
function useFootReveal(ref) {
  useEffect(() => {
    const root = ref.current;
    if (reducedMotion) { root.style.setProperty('--foot', 1); return undefined; }
    let frame = 0;
    const run = () => {
      frame = 0;
      const { top, bottom } = root.getBoundingClientRect(), vh = window.innerHeight;
      // From its top at the foot of the screen to its own foot there: the page's end, so it is all in by then.
      const p = Math.min(1, Math.max(0, (vh - top) / Math.max(1, bottom - top)));
      root.style.setProperty('--foot', p.toFixed(4));
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(run); };
    run();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); cancelAnimationFrame(frame); };
  }, [ref]);
}

/**
 * The foot of the page.
 *
 * "Hats off.", the hat itself between its words, under the band of its straw (FooterHat). Under each word a line:
 * the thanks, and the address. Then the links, on a ribbon of the hat's own red, and the last line.
 */
export default function Footer({ hatRef }) {
  const ref = useRef(null);
  useFootReveal(ref);
  const [hats, off] = FOOTER.words;
  return (
    <footer className="foot" aria-label="Footer" ref={ref}>
      <div className="foot__scene">
        <FooterHatCanvas hatRef={hatRef} />
        <p className="foot__sr">{FOOTER.words.join(' ')}</p>
        <div className="foot__side foot__side--left">
          <p className="foot__big" aria-hidden="true">{hats}</p>
          <p className="foot__line">{FOOTER.thanks}</p>
        </div>
        <div className="foot__side foot__side--right">
          <p className="foot__big" aria-hidden="true">{off}</p>
          <p className="foot__line">{FOOTER.invite}<br /><a className="foot__mail" href={`mailto:${PERSON.email}`}>{PERSON.email}</a></p>
        </div>
      </div>

      <ul className="foot__ribbon">
        {RIBBON.map(({ label, href, note, here }, i) => (
          <li key={label} style={{ '--c': i }}>
            <a href={href} {...(here ? {} : { target: '_blank', rel: 'noopener noreferrer' })}>
              <span className="foot__note">{note}</span>
              <span className="foot__name">{label}</span>
            </a>
          </li>
        ))}
      </ul>

      <div className="foot__last">
        <p>© {new Date().getFullYear()} {PERSON.name}. {CONTACT.credit}</p>
        <a href={FOOTER.privacy.href}>{FOOTER.privacy.label}</a>
        <a className="foot__top" {...sectionLink('top')}>{FOOTER.top} <span aria-hidden="true">↑</span></a>
      </div>
    </footer>
  );
}
