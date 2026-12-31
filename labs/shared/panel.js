import ring from '../../src/assets/monogram-ring.svg?raw';

/** Buttons in the logo's ring, and the speaker, as markup for pages without React. */
const RING = / d="([^"]+)"/.exec(ring)[1];
// (The logo's ring as a button's border, cut and bridged as in components/ui/RingButton.jsx.)
const cap = box => `<svg viewBox="${box}"><path d="${RING}" fill-rule="evenodd"/></svg>`;
export const PILL = `<span class="ring-border" aria-hidden="true">${cap('9 12.5 477.5 946').replace('<svg', '<svg class="ring-border__cap"')}<svg class="ring-border__span" viewBox="0 12.5 1 946" preserveAspectRatio="none"><rect y="12.5" width="1" height="23.5"/><rect y="934" width="1" height="24.5"/></svg>${cap('486.5 12.5 477.5 946').replace('<svg', '<svg class="ring-border__cap"')}</span>`;
export const ROUND = `<span class="ring-border ring-border--round" aria-hidden="true">${cap('9 12.5 955 946')}</span>`;
export const SPEAKER = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path class="sound-on" d="M15.2 9.2a4 4 0 0 1 0 5.6M17.8 6.6a7.6 7.6 0 0 1 0 10.8"/><path class="sound-off" d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';
