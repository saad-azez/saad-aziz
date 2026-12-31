import ring from '../../assets/monogram-ring.svg?raw';
import letters from '../../assets/monogram-letters.svg?raw';
import './frame.css';

/**
 * The frame every lab piece stands in: the mark and the piece's number, its sound, the way to the rest of the work; and
 * at the foot its two lines (ink, then wine, as on the home page) and what to do with it. The piece itself has the whole
 * screen behind. A new piece: `frame({ number, lines, hint, touch })`, and a canvas.
 */
const RING = / d="([^"]+)"/.exec(ring)[1];
// (The logo's ring as a button's border, cut and bridged as in components/ui/RingButton.jsx.)
const cap = box => `<svg viewBox="${box}"><path d="${RING}" fill-rule="evenodd"/></svg>`;
const PILL = `<span class="ring-border" aria-hidden="true">${cap('9 12.5 477.5 946').replace('<svg', '<svg class="ring-border__cap"')}<svg class="ring-border__span" viewBox="0 12.5 1 946" preserveAspectRatio="none"><rect y="12.5" width="1" height="23.5"/><rect y="934" width="1" height="24.5"/></svg>${cap('486.5 12.5 477.5 946').replace('<svg', '<svg class="ring-border__cap"')}</span>`;
const ROUND = `<span class="ring-border ring-border--round" aria-hidden="true">${cap('9 12.5 955 946')}</span>`;

export function frame({ number, lines, hint, touch = hint }) {
  const top = document.createElement('header'), foot = document.createElement('div');
  top.className = 'frame__top';
  top.innerHTML = `<a class="frame__mark" href="/" aria-label="Saad Aziz, home"><span class="frame__letters">${letters}</span><span class="frame__ring">${ring}</span></a>
    <p class="frame__number">Lab ${String(number).padStart(2, '0')}</p>
    <button type="button" class="ring-btn ring-btn--round frame__sound" aria-label="Sound" aria-pressed="false" hidden>${ROUND}<svg class="frame__speaker" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path class="frame__on" d="M15.2 9.2a4 4 0 0 1 0 5.6M17.8 6.6a7.6 7.6 0 0 1 0 10.8"/><path class="frame__off" d="M16 9.5l5 5M21 9.5l-5 5"/></svg></button>
    <a class="ring-btn ring-btn--pill frame__work" href="/">${PILL}<span class="ring-btn__label">See my work</span></a>`;
  foot.className = 'frame__foot';
  foot.innerHTML = '<h1><span></span> <span></span></h1><p class="frame__hint"></p><p class="frame__hint frame__hint--touch"></p>';
  foot.querySelectorAll('h1 span').forEach((s, i) => { s.textContent = lines[i]; });
  foot.querySelectorAll('.frame__hint').forEach((p, i) => { p.textContent = [hint, touch][i]; });
  document.body.prepend(top);
  document.body.append(foot);
  return { sound: top.querySelector('.frame__sound'), hide: () => { top.hidden = foot.hidden = true; } };
}
