import { useEffect, useRef } from 'react';
import FooterHat from '../../webgl/footer/FooterHat.js';

/** The band of straw across the head of the footer, pouring into the hat (webgl/footer/FooterHat; in `hatRef`, for the contact to toss a coin into). */
export default function FooterHatCanvas({ hatRef }) {
  const ref = useRef(null);
  useEffect(() => {
    const hat = new FooterHat(ref.current);
    if (hatRef) hatRef.current = hat;
    if (import.meta.env.DEV) window.__hat = hat;
    const resize = new ResizeObserver(() => hat.resize());
    resize.observe(ref.current);
    const seen = new IntersectionObserver(([entry]) => hat.setVisible(entry.isIntersecting));
    seen.observe(ref.current);
    // (Had from a screen and a half off: in place before it is seen, and before a coin is tossed into it from the form.)
    const near = new IntersectionObserver(([entry]) => hat.setNear(entry.isIntersecting), { rootMargin: '150% 0px' });
    near.observe(ref.current);
    return () => { resize.disconnect(); seen.disconnect(); near.disconnect(); hat.dispose(); if (hatRef) hatRef.current = null; };
  }, [hatRef]);
  return <canvas className="contact__hat" ref={ref} aria-hidden="true" />;
}
