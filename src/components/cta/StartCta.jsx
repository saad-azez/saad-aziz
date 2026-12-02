import { useEffect, useState } from 'react';
import { sectionLink } from '../../lib/sectionLink.js';
import './StartCta.css';

/**
 * Start a project: a small pill at the foot of the screen that follows the reader down the page once the hero is
 * behind them, and takes them straight to the form. It steps aside while the form itself is on screen.
 */
export default function StartCta({ visible }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!visible) return undefined;
    let raf = 0;
    const check = () => {
      raf = 0;
      const contact = document.getElementById('contact');
      const top = contact ? contact.getBoundingClientRect().top : Infinity;
      setShown(window.scrollY > window.innerHeight * 0.9 && top > window.innerHeight * 0.85);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(check); };
    check();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); };
  }, [visible]);

  return (
    <a className="start-cta" data-shown={shown} aria-hidden={!shown} tabIndex={shown ? undefined : -1} {...sectionLink('contact')}>
      Start a project
      <span className="start-cta__arrow" aria-hidden="true">→</span>
    </a>
  );
}
