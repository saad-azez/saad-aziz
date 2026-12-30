import LoaderWorker from './loader.worker.js?worker&inline';
import { LoaderScene } from './LoaderScene.js';
import { reducedMotion } from './reducedMotion.js';
import { pixelRatio } from '../../lib/device.js';
import './Loader.css';

/**
 * Puts the loader up, before any of the rest of the site has been fetched, and
 * gives the page its handle on it: `progress(0-1)`, `ready()`, `onReveal(fn)`,
 * `onFinish(fn)`.
 *
 * Three ways to run, each the fallback of the one before, so there is always a
 * way off the loader:
 * 1. In a worker, on an OffscreenCanvas: untouched by anything on the main thread.
 *    (The worker is inlined as a blob: a page cannot start a worker from another
 *    domain, which is where the site's files are served from on Webflow.)
 * 2. The same scene on the main thread, where a browser has no OffscreenCanvas, and always in Safari and on an iPhone or
 *    iPad (WEBKIT): there the worker was the slower way (iPhone 12, iOS 27: the first picture after 1 to 1.9 s, against
 *    about .4 on the main thread).
 * 3. No WebGL at all: a plain cover in the ground colour with the count on it, which fades away.
 *
 * The page's colours and sizes are read from its CSS once, as the loader is put up: that CSS has to be there by then. (Safari
 * does not hold the page's script back for a stylesheet still on its way: read without it, every colour is black, and the
 * loader was a black sheet to the end. So it is in the page itself: vite.config.js, `styled`.)
 *
 * `onShowing(fn)`: once there is something on the screen. The rest of the site is started then (main.jsx): a browser
 * cannot put up what the worker has drawn while the main thread is busy, and starting the site keeps it busy.
 */

/** How long before the page is let out regardless, if the scene never answers (a dead worker, say). */
const FAILSAFE = 20000;
/** The worker is asked after this often (ms), and is taken over from when it has said nothing this many times in a row. */
const WATCH = 500;
const SILENCES = 4;
/** The site is not kept waiting for the loader's first picture longer than this. */
const SHOW_BY = 900;

/** Safari, and every browser on an iPhone or iPad. */
const WEBKIT = typeof window !== 'undefined' && 'GestureEvent' in window;

function colour(probe, name) {
  probe.style.color = `var(${name})`;
  const [r, g, b] = getComputedStyle(probe).color.match(/[\d.]+/g).map(Number);
  return [r / 255, g / 255, b / 255];
}

function readOptions(root) {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:absolute;visibility:hidden;width:var(--gutter);font-size:var(--step-display);line-height:0';
  root.append(probe);
  const display = parseFloat(getComputedStyle(probe).fontSize);
  const gutter = probe.getBoundingClientRect().width;
  probe.style.fontSize = 'var(--step-unit)';
  const unit = parseFloat(getComputedStyle(probe).fontSize);
  const colours = {
    glow: colour(probe, '--ground-glow'), ground: colour(probe, '--ground'), edge: colour(probe, '--ground-edge'),
    ink: colour(probe, '--ink'), accent: colour(probe, '--accent'),
  };
  probe.remove();
  return { colours, metrics: { gutter, display, unit } };
}

export function startLoader({ seen = false } = {}) {
  const root = document.createElement('div');
  root.className = 'loader';
  root.setAttribute('role', 'progressbar');
  root.setAttribute('aria-label', 'Loading Saad Aziz portfolio');
  root.setAttribute('aria-valuemin', '0');
  root.setAttribute('aria-valuemax', '100');
  root.setAttribute('aria-valuenow', '0');
  document.body.append(root);

  const size = () => ({
    width: root.clientWidth || innerWidth,
    height: root.clientHeight || innerHeight,
    dpr: pixelRatio(),
  });
  const options = { ...readOptions(root), ...size(), middle: innerHeight / 2, seen, reduced: reducedMotion };

  const handlers = { showing: [], reveal: [], finish: [] };
  const happened = { showing: false, reveal: false, finish: false };
  const fire = name => {
    if (happened[name]) return;
    happened[name] = true;
    handlers[name].forEach(fn => fn());
  };

  // What happened, in the page's time (ms), for lib/perf's report: how it ran, and when it heard what.
  const trail = [];
  const note = what => trail.push([Math.round(performance.now()), what]);
  let send = () => {};
  let scene = null, worker = null, readySaid = false, lastProgress = -1;
  let watchTimer = 0, showTimer = 0, failsafeTimer = 0, silences = 0;

  const clear = () => {
    clearInterval(watchTimer); clearTimeout(showTimer); clearTimeout(failsafeTimer);
    window.removeEventListener('resize', onResize);
    worker?.terminate(); worker = null;
    scene?.stop(); scene = null;
    root.remove();
  };
  const finish = () => { fire('showing'); fire('reveal'); clear(); fire('finish'); };

  // Nothing could draw the sheet: a plain cover, gone as soon as the page is ready.
  const plain = () => {
    if (root.classList.contains('loader--plain')) return;
    note('plain cover (no WebGL)');
    worker?.terminate(); worker = null;
    scene?.stop(); scene = null;
    root.querySelector('canvas')?.remove();
    root.classList.add('loader--plain');
    const count = document.createElement('span');
    count.className = 'loader__plain-count';
    count.setAttribute('aria-hidden', 'true');
    const show = value => { count.textContent = `${Math.round(value * 100)}%`; };
    show(Math.max(0, lastProgress));
    root.append(count);
    fire('showing');
    send = message => {
      if (message.type === 'progress') show(message.value);
      if (message.type !== 'ready') return;
      show(1);
      fire('reveal');
      root.classList.add('loader--plain-out');
      setTimeout(() => { note('done'); window.dispatchEvent(new CustomEvent('loader:done', { detail: { plain: true, trail } })); finish(); }, 320);
    };
    if (readySaid) send({ type: 'ready' });
  };

  const receive = message => {
    silences = 0;
    if (message.type === 'started') note(`started (${worker ? 'worker' : 'main thread'})`);
    else if (message.type === 'showing') { note('showing'); fire('showing'); }
    else if (message.type === 'count') root.setAttribute('aria-valuenow', String(message.value));
    else if (message.type === 'reveal') { note('rip'); fire('reveal'); }
    else if (message.type === 'failed') { note(worker ? 'worker failed' : 'failed'); takeOver(); }
    else if (message.type === 'done') {
      note('done');
      window.dispatchEvent(new CustomEvent('loader:done', { detail: { ...message.stats, trail } }));
      finish();
    }
  };

  const canvasElement = () => {
    root.querySelector('canvas')?.remove();
    const canvas = document.createElement('canvas');
    canvas.className = 'loader__stage';
    canvas.setAttribute('aria-hidden', 'true');
    root.append(canvas);
    return canvas;
  };

  const replay = () => {
    if (lastProgress >= 0) send({ type: 'progress', value: lastProgress });
    if (readySaid) send({ type: 'ready' });
  };

  // Whoever was drawing has stopped: the next way to run. (Once the page has been let out there is nothing left to show.)
  function takeOver() {
    if (happened.reveal) { note('stopped after the rip'); window.dispatchEvent(new CustomEvent('loader:done', { detail: { trail } })); finish(); }
    else if (worker) runOnMainThread();
    else plain();
  }

  function runOnMainThread() {
    worker?.terminate(); worker = null;
    clearInterval(watchTimer);
    try {
      scene = new LoaderScene(canvasElement(), receive, options);
      send = message => {
        if (message.type === 'progress') scene?.setProgress(message.value);
        else if (message.type === 'ready') scene?.setReady();
        else if (message.type === 'resize') scene?.resize(message.size);
      };
      scene.start();
      replay();
    } catch {
      plain();
    }
  }

  const onResize = () => send({ type: 'resize', size: size() });
  window.addEventListener('resize', onResize);

  const canWork = !WEBKIT && typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined'
    && 'transferControlToOffscreen' in HTMLCanvasElement.prototype;
  if (canWork) {
    try {
      worker = new LoaderWorker();
      worker.onmessage = event => receive(event.data);
      worker.onerror = () => { note('worker error'); takeOver(); };
      const canvas = canvasElement().transferControlToOffscreen();
      worker.postMessage({ type: 'init', canvas, options }, [canvas]);
      send = message => worker?.postMessage(message);
      note('worker created');
      // A worker that never answers, or stops: the main thread takes over. (Counted in turns, not by the clock, so a busy
      // main thread, which has not heard it yet, does not take it for silent. A hidden tab draws nothing.)
      watchTimer = setInterval(() => {
        silences = document.hidden ? 0 : silences + 1;
        if (silences > SILENCES) { note('worker silent'); takeOver(); }
      }, WATCH);
    } catch {
      runOnMainThread();
    }
  } else {
    runOnMainThread();
  }

  showTimer = setTimeout(() => fire('showing'), SHOW_BY);

  // Whatever else goes wrong, the page is never left behind the sheet. (A hidden tab draws nothing,
  // so the time only counts while it can be seen.)
  const failsafe = () => {
    if (document.hidden) failsafeTimer = setTimeout(failsafe, 1000);
    else { note('failsafe: never finished'); window.dispatchEvent(new CustomEvent('loader:done', { detail: { failsafe: true, trail } })); finish(); }
  };
  failsafeTimer = setTimeout(failsafe, FAILSAFE);

  return {
    progress(value) {
      if (value <= lastProgress) return;
      if (lastProgress < 0) note('first progress');
      lastProgress = value;
      send({ type: 'progress', value });
    },
    ready() {
      if (readySaid) return;
      readySaid = true;
      note('page ready');
      send({ type: 'ready' });
    },
    onShowing(fn) { if (happened.showing) fn(); else handlers.showing.push(fn); },
    onReveal(fn) { if (happened.reveal) fn(); else handlers.reveal.push(fn); },
    onFinish(fn) { if (happened.finish) fn(); else handlers.finish.push(fn); },
  };
}
