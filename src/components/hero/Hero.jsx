import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { EASE, reducedMotion } from '../../brand/motion.js';
import { onScreenResize } from '../../lib/viewport.js';
import { inTurns } from '../../lib/turns.js';
import WordmarkScene from '../../webgl/hero/WordmarkScene.js';
import { stage } from '../../webgl/stage/DotStage.js';
import WordSwap from './WordSwap.jsx';
import { HERO, PERSON } from '../../content/site.js';
import './Hero.css';

export default function Hero({ reveal, animateText, onReady }) {
  const rootRef = useRef(null);
  const canvasRef = useRef(null);
  const sceneRef = useRef(null);
  const wordRef = useRef(null);
  const readyRef = useRef(onReady);
  readyRef.current = onReady;
  // The word's room and whether it is out, for the scene to take up once it is made.
  const measureRef = useRef(null);
  const revealRef = useRef(reveal);
  revealRef.current = reveal;
  const [, setFailure] = useState(null);

  useEffect(() => {
    const scene = new WordmarkScene(canvasRef.current);
    let made = false;
    // Once the entrance has settled, the stage may borrow the dot of the i.
    scene.onRest = () => stage.heroAtRest();
    // Ready once what the first screen draws is on the GPU, so none of it is compiled during the rip. (Never held
    // for long: a slow or failed model download only means it is compiled when it first appears.)
    let told = false;
    const ready = () => { if (!told) { told = true; readyRef.current?.(); } };
    let cap = 0;
    // Made a turn at a time, behind the loader and after the stage (lib/turns), which it is then given to.
    const making = inTurns(function* make() {
      yield* scene.building();
      made = true;
      sceneRef.current = scene;
      stage.attachHero(scene);
      scene.setVisible(false);
      scene.mount();
      measureRef.current?.();
      if (revealRef.current) scene.setVisible(true);
      cap = setTimeout(ready, 6000);
      scene.prepare().then(ready, ready);
    });
    // (Not to be made at all, with no WebGL: the site says so itself: App, SiteBoundary.)
    making.done.catch(error => setFailure(() => { throw error; }));
    return () => {
      making.cancel();
      clearTimeout(cap);
      sceneRef.current = null;
      if (!made) { scene.renderer?.dispose(); return; }
      stage.attachHero(null);
      scene.dispose();
    };
  }, []);

  useEffect(() => {
    // The word is centred in the space between the two hairlines: measured down from the hero's own top, not the
    // screen's. (Measured again while the reader is further down the page, as when the window changes size, the hero is
    // far above the screen, and the word was put up there with it: gone when they came back.)
    const measure = () => {
      const box = wordRef.current?.getBoundingClientRect();
      const left = document.querySelector('.rail--left')?.getBoundingClientRect();
      const right = document.querySelector('.rail--right')?.getBoundingClientRect();
      const top = rootRef.current?.getBoundingClientRect().top ?? 0;
      // (The copy under it, by where it is laid out: it comes in from a little lower.)
      const copy = rootRef.current?.querySelector('.hero__bottom');
      const floor = copy ? copy.getBoundingClientRect().top + parseFloat(getComputedStyle(copy).paddingTop) : Infinity;
      if (box) sceneRef.current?.setBand(box.top - top, box.bottom - top,
        left?.right ?? 0, right?.left ?? innerWidth, floor - top);
    };
    measureRef.current = measure;
    measure();
    const observer = new ResizeObserver(measure);
    if (wordRef.current) observer.observe(wordRef.current);
    const stopResize = onScreenResize(measure);
    return () => { observer.disconnect(); stopResize(); };
  }, []);

  useEffect(() => { sceneRef.current?.setVisible(reveal); }, [reveal]);

  // Any scroll, key, click or touch during the introduction skips to its end.
  useEffect(() => {
    if (!reveal) return;
    const events = ['wheel', 'keydown', 'pointerdown', 'touchstart'];
    const skip = () => {
      sceneRef.current?.skipIntro();
      events.forEach(type => window.removeEventListener(type, skip, true));
    };
    events.forEach(type => window.addEventListener(type, skip, { capture: true, passive: true }));
    return () => events.forEach(type => window.removeEventListener(type, skip, true));
  }, [reveal]);

  useLayoutEffect(() => {
    if (!animateText) return;
    const context = gsap.context(() => {
      const root = rootRef.current;
      const lines = root.querySelectorAll('.hero__rule');
      const bottom = root.querySelectorAll('.hero__headline, .hero__intro');
      if (reducedMotion) {
        gsap.to([...lines, ...bottom], { autoAlpha: 1, duration: .2, ease: EASE.blend });
        return;
      }
      gsap.timeline({ defaults: { ease: EASE.arrive } })
        // (The line fades in, whole, with the copy it belongs to, as the header's does.)
        .fromTo(lines, { autoAlpha: 0 }, { autoAlpha: 1, duration: .8, ease: EASE.blend }, .35)
        .fromTo(bottom, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: .9, stagger: .1, clearProps: 'transform' }, .35);
    }, rootRef);
    return () => context.revert();
  }, [animateText]);

  return (
    <section className="hero" ref={rootRef} aria-labelledby="hero-title">
      <h1 id="hero-title" className="hero__title">{PERSON.name} (Saadi), {PERSON.role.toLowerCase()}</h1>
      <canvas ref={canvasRef} className="hero__canvas" aria-hidden="true" />

      <div className={`hero__frame${reveal ? ' hero__frame--visible' : ''}`}>
        {/* The header's room: the header itself is the site's, fixed over every chapter (components/header). */}
        <div className="hero__top hero__top--spacer" aria-hidden="true" />

        <div className="hero__word" ref={wordRef} aria-hidden="true" />

        <footer className="hero__bottom">
          <span className="hero__rule hero__rule--bottom" aria-hidden="true" />
          <div className="hero__headline">
            <p className="hero__greeting">{HERO.greeting.before} <WordSwap lead={HERO.greeting.lead} words={HERO.greeting.words} label={HERO.greeting.label} play={animateText} hold={4.5} delay={3.5} />{HERO.greeting.after}</p>
            <h2>{HERO.headline[0]}<br /><em>{HERO.headline[1]}</em></h2>
          </div>
          <div className="hero__intro">
            <p>{HERO.offer.before} <WordSwap lead={HERO.offer.lead} words={HERO.offer.words} label={HERO.offer.label} play={animateText} hold={4.5} delay={5.8} reserve /></p>
          </div>
        </footer>
      </div>
    </section>
  );
}
