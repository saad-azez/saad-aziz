import { frame as labFrame } from '../shared/frame/frame.js';
import { loadHat } from '../../src/webgl/hatModel.js';
import { Gadget } from './Gadget.js';
import { soundtrack } from './sound.js';
import { AT, LOOP } from './time.js';

/** The New Year's greeting (labs/2027/index.html). */
const el = document.querySelector('.year');
const { sound, hide } = labFrame({ lines: ['Out with the 6,', 'in with the 7.'], hint: 'Click the keys, or type 2, 0, 2, 7.', touch: 'Tap the keys.' });
const still = matchMedia('(prefers-reduced-motion: reduce)').matches, filming = import.meta.env.DEV && location.search === '?film';
const faces = ['400 80px "DM Serif Display"', '300 80px Manrope', '400 40px Manrope'].map(f => document.fonts.load(f));

Promise.race([Promise.allSettled(faces), new Promise(r => setTimeout(r, 4000))]).then(() => loadHat().catch(() => null)).then(hat => {
  let gadget;
  try { gadget = new Gadget(el, hat); } catch (error) {
    console.warn('[2027] no 3D here', error);
    document.querySelector('.year__flat').hidden = false;
    return;
  }
  if (import.meta.env.DEV) Object.assign(window, { gadget, soundtrack });
  if (filming) { hide(); document.body.dataset.ready = ''; return; }

  const start = performance.now(), aim = { x: 0, y: 0 };
  let resizing = false;
  addEventListener('resize', () => { resizing = true; });
  if (still) {
    const show = () => { if (resizing) gadget.resize(); resizing = false; gadget.draw(5.95, 0); };
    show();
    addEventListener('resize', show);
    return;
  }
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { aim.x = e.clientX / innerWidth * 2 - 1; aim.y = 1 - e.clientY / innerHeight * 2; el.style.cursor = gadget.under(e.clientX, e.clientY) === undefined ? '' : 'pointer'; } });
  // The keys: under a finger, or the same ones on a keyboard (each 2 in its turn).
  let ctx, playing, second = false;
  const press = i => {
    if (!gadget.press(i, (performance.now() - start) / 1000)) return;
    if (playing) { const click = Object.assign(ctx.createBufferSource(), { buffer: playing.buffer }); click.connect(ctx.destination); click.start(0, AT.press, .14); }
  };
  el.addEventListener('pointerdown', e => { const i = gadget.under(e.clientX, e.clientY); if (i !== undefined) press(i); });
  addEventListener('keydown', e => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === '2') { press(second ? 2 : 0); second = !second; } else if (e.key === '0') press(1); else if (e.key && e.key === gadget.last((performance.now() - start) / 1000)) press(3);
  });
  /** The loop's sounds from where the picture is, and a little on: what is played now is heard only `lag` from now. */
  const clock = () => (performance.now() - start) / 1000, lag = () => ctx.outputLatency || ctx.baseLatency || 0;
  const play = buffer => {
    playing?.stop();
    playing = Object.assign(ctx.createBufferSource(), { buffer, loop: true });
    playing.connect(ctx.destination);
    const soon = ctx.currentTime + .03;
    playing.zero = soon - (clock() + .03 + lag());
    playing.start(soon, (clock() + .03 + lag()) % LOOP);
  };
  // How far what is heard is behind the picture. (A phone that slept, or was given other headphones, comes back out of step.)
  const late = () => ctx.state === 'running' ? clock() + lag() - (ctx.currentTime - playing.zero) : 0;
  let then = start;
  const frame = now => {
    if (resizing) { gadget.resize(); resizing = false; }
    const near = 1 - Math.exp(-(now - then) / 180);
    then = now;
    gadget.lean.x += (aim.x - gadget.lean.x) * near;
    gadget.lean.y += (aim.y - gadget.lean.y) * near;
    const t = Math.max(0, now - start) / 1000;
    gadget.draw(t, t);
    if (playing && Math.abs(late()) > .04) play(playing.buffer);
    requestAnimationFrame(frame);
  };
  if (import.meta.env.DEV) window.late = () => playing && late();
  requestAnimationFrame(frame);

  // Silent until asked.
  sound.hidden = false;
  sound.addEventListener('click', async () => {
    if (playing) { playing.stop(); playing = null; } else {
      ctx ??= new (window.AudioContext || window.webkitAudioContext)();
      const awake = ctx.resume(), buffer = await soundtrack(ctx.sampleRate);
      await awake;
      play(buffer);
    }
    sound.setAttribute('aria-pressed', String(!!playing));
  });
});
