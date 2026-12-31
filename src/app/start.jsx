import { startTransition } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { startSmoothScroll } from '../lib/smoothScroll.js';
import { keepPlace } from '../lib/resume.js';
import { followHand } from '../lib/hand.js';
import gsap from 'gsap';
import { perf } from '../lib/perf.js';
import { watchFrameBudget } from '../webgl/frameBudget.js';

/** The site itself: fetched after the loader is up (main.jsx). */
export function start(loader) {
  // (?perf: GSAP's listeners and tweens timed from the first one.)
  perf.gsap(gsap);
  // Smooth scrolling, started before anything that reads the scroll joins the ticker.
  startSmoothScroll();
  keepPlace();
  followHand();
  // Once the opening has settled (gpuWork.js waits as long), the canvases' resolution follows the frame rate.
  window.addEventListener('loader:done', () => setTimeout(watchFrameBudget, 4000), { once: true });
  // (As a transition: React works the page out in short turns too, not all in one.)
  const root = createRoot(document.getElementById('root'));
  startTransition(() => root.render(<App loader={loader} />));
}
