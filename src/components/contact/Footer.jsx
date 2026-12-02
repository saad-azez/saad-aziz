import { useEffect, useRef } from 'react';
import { CONTACT, FOOTER, PERSON } from '../../content/site.js';
import { reducedMotion } from '../../brand/motion.js';
import Words from '../ui/Words.jsx';
import { useHomeTime } from '../../lib/useHomeTime.js';
import { sectionLink } from '../../lib/sectionLink.js';
import FooterHatCanvas from './FooterHat.jsx';
import './Footer.css';

const live = list => list.filter(link => link.href);
const HIRE = live(PERSON.hire);
const FOLLOW = live(PERSON.links).filter(link => link.label !== 'GitHub');
const SOURCE = live(PERSON.links).filter(link => link.label === 'GitHub');

/** A role in the billing block: two small words stacked, as a poster sets "a film by". */
const Role = ({ words }) => (
  <span className="foot__role" aria-hidden="true"><span>{words[0]}</span><span>{words[1]}</span></span>
);

/** One credit: its role, then its names. Left out when it has none. */
function Credit({ role, label, index, children }) {
  if (!children.length) return null;
  return (
    <li className="foot__credit" style={{ '--c': index }}>
      <Role words={role} />
      <span className="foot__sr">{label}: </span>
      {children}
    </li>
  );
}

const out = link => <a key={link.label} className="foot__name" href={link.href} target="_blank" rel="noopener noreferrer">{link.label}</a>;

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
 * The foot of the page, set as the foot of a film poster.
 *
 * The straw hat over it all (FooterHat: a band of its straw across the top,
 * pouring into the hat), a line tucked under its brim on either side (the
 * invitation and the address; the time where Saad is), then every way to find
 * him as one billing block, the dense credits at a poster's foot (small roles
 * stacked, big names between them), and the last line under a rule.
 */
export default function Footer() {
  const time = useHomeTime();
  const ref = useRef(null);
  useFootReveal(ref);
  return (
    <footer className="foot" aria-label="Footer" ref={ref}>
      <div className="foot__scene">
        <FooterHatCanvas />
        <div className="foot__under foot__under--left">
          <p className="foot__label">{FOOTER.invite.label}</p>
          <p className="foot__invite foot__words" aria-label={FOOTER.invite.text}><Words text={FOOTER.invite.text} /></p>
          <a className="foot__mail" href={`mailto:${PERSON.email}`}>{PERSON.email}</a>
        </div>
        <div className="foot__under foot__under--right">
          <p className="foot__label">{PERSON.city}</p>
          <p className="foot__time foot__words"><span className="w" style={{ '--i': 0 }}><span className="foot__clock">{time}</span> </span><Words text="in Karachi" from={1} /></p>
          <p className="foot__role-line">{PERSON.role}</p>
        </div>
      </div>

      <div className="foot__billing">
        <ul className="foot__row">
          <Credit index={0} role={FOOTER.billing.hire} label="Hire me on">{HIRE.map(out)}</Credit>
          <Credit index={1} role={FOOTER.billing.follow} label="Follow me on">{FOLLOW.map(out)}</Credit>
          <Credit index={2} role={FOOTER.billing.source} label="The source">{SOURCE.map(out)}</Credit>
        </ul>
        <ul className="foot__row foot__row--quiet">
          <Credit index={3} role={FOOTER.billing.pages} label="The pages">
            {FOOTER.pages.map(page => <a key={page.id} className="foot__name foot__name--page" {...sectionLink(page.id)}>{page.label}</a>)}
          </Credit>
          <Credit index={4} role={FOOTER.billing.write} label="Or write">{[
            <a key="mail" className="foot__name foot__name--page" href={`mailto:${PERSON.email}`}>Email</a>,
          ]}</Credit>
        </ul>
      </div>

      <div className="foot__last">
        <p>© {new Date().getFullYear()} {PERSON.name}</p>
        <p>{CONTACT.credit}</p>
        <a className="foot__top" {...sectionLink('top')}>{FOOTER.top} <span aria-hidden="true">↑</span></a>
      </div>
    </footer>
  );
}
