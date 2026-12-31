import ring from '../../../src/assets/monogram-ring.svg?raw';
import letters from '../../../src/assets/monogram-letters.svg?raw';
import { PILL, ROUND, SPEAKER } from '../panel.js';
import './frame.css';

/**
 * The frame a lab stands in, on a page of its own: the mark, its sound, the way to the rest of the
 * work; and at the foot its two lines (ink, then wine, as on the home page) and what to do with it. The lab itself has the whole
 * screen behind.
 */
export function frame({ lines, hint = '', touch = hint }) {
  const top = document.createElement('header'), foot = document.createElement('div');
  top.className = 'frame__top';
  top.innerHTML = `<a class="frame__mark" href="/" aria-label="Saad Aziz, home"><span class="frame__letters">${letters}</span><span class="frame__ring">${ring}</span></a>
    <button type="button" class="ring-btn ring-btn--round frame__sound" aria-label="Sound" aria-pressed="false" hidden>${ROUND}${SPEAKER}</button>
    <a class="ring-btn ring-btn--pill frame__work" href="/">${PILL}<span class="ring-btn__label">See my work</span></a>`;
  foot.className = 'frame__foot';
  foot.innerHTML = '<h1 class="frame__lines"><span></span> <span></span></h1><p class="frame__hint"></p><p class="frame__hint frame__hint--touch"></p>';
  foot.querySelectorAll('.frame__lines span').forEach((s, i) => { s.textContent = lines[i]; });
  foot.querySelectorAll('.frame__hint').forEach((p, i) => { p.textContent = [hint, touch][i]; });
  document.body.prepend(top);
  document.body.append(foot);
  return { sound: top.querySelector('.frame__sound'), hide: () => { top.hidden = foot.hidden = true; } };
}
