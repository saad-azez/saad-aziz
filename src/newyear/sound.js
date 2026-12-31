import { AT, FORM, LOOP, WORDS } from './time.js';

/** One turn of the loop's sounds, made here (no recordings): the keys, the pop, the landing, the typing, two notes for the smile. */
export function soundtrack(rate = 48000) {
  const ctx = new OfflineAudioContext(2, LOOP * rate, rate), out = ctx.createDynamicsCompressor();
  out.connect(ctx.destination);
  const hiss = ctx.createBuffer(1, rate, rate), data = hiss.getChannelData(0);
  let seed = 7;
  for (let i = 0; i < rate; i++) { seed = (seed * 16807) % 2147483647; data[i] = seed / 1073741823.5 - 1; }
  const fade = (at, level, long, rise = .001) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level, at + rise);
    g.gain.exponentialRampToValueAtTime(.0001, at + rise + long);
    g.connect(out);
    return g;
  };
  const noise = (at, level, long, type, hz, q = 1, to = hz, rise) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    s.buffer = hiss; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(hz, at); f.frequency.exponentialRampToValueAtTime(to, at + long);
    s.connect(f).connect(fade(at, level, long, rise));
    s.start(at, (at * .37) % .5, long + .1);
  };
  const tone = (at, level, long, hz, to = hz, type = 'sine', rise) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(hz, at); o.frequency.exponentialRampToValueAtTime(to, at + long);
    o.connect(fade(at, level, long, rise));
    o.start(at); o.stop(at + long + .1);
  };
  const key = (at, level = 1, hz = 190) => { noise(at, .5 * level, .025, 'bandpass', 2600, 1.2); tone(at, .5 * level, .07, hz, hz * .6); noise(at + .055, .16 * level, .02, 'bandpass', 3800, 1.5); };

  key(AT.press);
  for (let at = AT.press + .16; at < AT.throw - .05; at += .16) tone(at, .035, .04, at % .32 < .16 ? 330 : 262, undefined, 'square');
  tone(AT.pop, .75, .13, 240, 980); noise(AT.pop, .5, .05, 'highpass', 1800); noise(AT.pop + .02, .16, .4, 'bandpass', 700, .8, 2600, .06);
  // The lasso: round and round, the snap of the noose, a squeak or two, and away. The hat, on its own, then down.
  for (let i = 0; i < 4; i++) noise(AT.throw + i * .17, .07 + .035 * i, .15, 'bandpass', 900 + i * 160, 2, 420, .06);
  noise(AT.catch, .5, .05, 'bandpass', 1900, 1.4); tone(AT.catch, .4, .09, 320, 150);
  [.14, .27].forEach((d, i) => tone(AT.catch + d, .07, .08, 720 + i * 120, 980 + i * 120, 'triangle', .02));
  noise(AT.yank, .4, .3, 'bandpass', 600, .9, 4200, .07); tone(AT.yank, .3, .2, 210, 860);
  tone(AT.yank + .3, .06, AT.hat - AT.yank - .35, 880, 330, 'sine', .1);
  noise(AT.hat, .34, .07, 'bandpass', 1300, .9, 700); tone(AT.hat, .28, .09, 210, 120); noise(AT.hat + .15, .12, .05, 'bandpass', 1500, 1, 900);
  noise(AT.fall, .14, .34, 'bandpass', 2600, .8, 600, .2);
  key(AT.land, 1.5, 130); tone(AT.land, .8, .18, 120, 58);
  // The 7 turns over; the dots rush across and settle, a letter at a time; two notes; the wink; and back.
  tone(AT.type, .16, .1, 520, 1040, 'triangle', .01);
  noise(AT.type + .05, .12, FORM * .7, 'bandpass', 900, .8, 5200, .3);
  [...WORDS].forEach((c, i) => c !== ' ' && noise(AT.type + FORM * (.68 + .2 * i / WORDS.length), .16, .025, 'bandpass', 2600 + 260 * ((i * 5) % 7), 3));
  tone(AT.type + FORM * .96, .2, .5, 659.25, undefined, 'triangle'); tone(AT.type + FORM * .96 + .11, .22, .8, 987.77, undefined, 'triangle');
  tone(AT.wink, .24, .3, 1975.5, undefined, 'triangle'); tone(AT.wink + .07, .1, .3, 2637, undefined, 'triangle');
  noise(AT.back, .09, .5, 'bandpass', 4200, .8, 700, .15);
  key(AT.swap, .5);
  return ctx.startRendering();
}
