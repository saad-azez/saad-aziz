import { useEffect, useRef } from 'react';
import FooterHat from '../../webgl/footer/FooterHat.js';

/** The band of straw across the head of the footer, pouring into the hat (webgl/footer/FooterHat). */
export default function FooterHatCanvas() {
  const ref = useRef(null);
  useEffect(() => {
    const hat = new FooterHat(ref.current);
    const resize = new ResizeObserver(() => hat.resize());
    resize.observe(ref.current);
    const seen = new IntersectionObserver(([entry]) => hat.setVisible(entry.isIntersecting));
    seen.observe(ref.current);
    return () => { resize.disconnect(); seen.disconnect(); hat.dispose(); };
  }, []);
  return <canvas className="contact__hat" ref={ref} aria-hidden="true" />;
}
