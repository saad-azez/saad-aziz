import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { CONTACT, PERSON } from '../../content/site.js';
import { EASE, reducedMotion } from '../../brand/motion.js';
import { copy } from '../work/EmailCard.jsx';
import RingButton from '../ui/RingButton.jsx';
import { initialsOf } from '../../webgl/coinMarks.js';
import { sendThroughWebflow } from '../../lib/webflowForm.js';
import { scrollToY } from '../../lib/smoothScroll.js';
import { clamp } from '../../lib/math.js';
import Footer from './Footer.jsx';
import Words from '../ui/Words.jsx';
import './Contact.css';

const EMPTY = { name: '', kind: '', budget: '', idea: '', email: '' };
/**
 * The questions, one to a screen (`key`: its field; `label`: the step's name over it; `ask`: the question,
 * set large). After the last, the whole of it as a letter, to read over and send.
 */
const STEPS = [
  { key: 'name', label: 'Your name', ask: 'First, what should I call you?' },
  { key: 'kind', label: 'The project', ask: 'What are we making?' },
  { key: 'budget', label: 'The budget', ask: 'And roughly what’s the budget?' },
  { key: 'idea', label: 'The idea', ask: 'Tell me the idea.' },
  { key: 'email', label: 'Your email', ask: 'Where should I write back?' },
];
const REVIEW = STEPS.length;
/** How long after a project is picked the form moves on by itself (ms): long enough to see it chosen. */
const PICKED = 520;
const BUDGET = CONTACT.budget;
/** The budget's range for the project picked (CONTACT.kinds), or the general one before any is. */
const rangeFor = kind => CONTACT.kinds.find(item => item.label === kind)?.budget
  ?? { min: BUDGET.min, max: BUDGET.max, step: BUDGET.step, typical: (BUDGET.min + BUDGET.max) / 2 };
/** A figure from one project's range carried to the same place in another's, on that one's step. */
const carry = (value, from, to) => {
  const at = clamp((Number(value) - from.min) / (from.max - from.min), 0, 1);
  return Math.round((to.min + at * (to.max - to.min)) / to.step) * to.step;
};
/** Short money for scale ends and cards: $1.5k, $12k. */
const short = value => `$${value >= 1000 ? `${+(value / 1000).toFixed(1)}k` : value}`;

/** A figure that rolls to each new value rather than jumping (the budget, as the project changes). */
function useRolling(target) {
  const [shown, setShown] = useState(target);
  const state = useRef({ v: target });
  useEffect(() => {
    if (reducedMotion || !target) { state.current.v = target; setShown(target); return undefined; }
    const tween = gsap.to(state.current, { v: target, duration: .7, ease: 'power3.out', onUpdate: () => setShown(state.current.v) });
    return () => tween.kill();
  }, [target]);
  return shown;
}
/** A budget as it is written: $4,500. */
const money = value => `$${Number(value).toLocaleString('en-US')}`;
const TODAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());

/** What is missing from the letter, field by field (the note written beside each), or nothing. */
function check(values) {
  const missing = {};
  if (!values.name.trim()) missing.name = 'A name, so I know who’s writing.';
  if (!values.kind) missing.kind = 'Pick the one that’s closest.';
  if (!values.budget) missing.budget = 'Slide it to a rough figure.';
  if (values.idea.trim().length < 8) missing.idea = 'A line or two is plenty.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) missing.email = 'An address I can reply to.';
  return missing;
}

/**
 * The letter as it is sent: its fields, under the Webflow form's own names
 * (CONTACT.fields), and the whole of it written out, for the email it becomes
 * if the form cannot take it.
 */
function letterOf(values) {
  const v = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, String(value).trim()]));
  const kind = CONTACT.kinds.find(item => item.label === v.kind);
  const budget = v.budget ? money(v.budget) : '';
  const F = CONTACT.fields;
  const fields = { [F.name]: v.name, [F.email]: v.email, [F.kind]: kind?.short ?? v.kind, [F.budget]: budget, [F.idea]: v.idea };
  const subject = `A letter from ${v.name}: ${kind?.short ?? v.kind}`;
  const body = `Dear Saad,\n\nMy name is ${v.name}, ${CONTACT.lead} ${v.kind}, ${BUDGET.lead} ${budget}.\n\nHere’s the idea:\n${v.idea}\n\nWrite back to me at ${v.email}.\n\nYours,\n${v.name}`;
  return { fields, subject, body, mailto: `mailto:${PERSON.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}` };
}

/** The torn top edge of the page: a ragged line, the same on every visit (a seeded walk, not Math.random). */
function tornEdge(points = 46) {
  let seed = 7;
  const next = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  const edge = Array.from({ length: points + 1 }, (_, i) => `${(i / points * 100).toFixed(2)}% ${(next() * 9 + (i % 2) * 3).toFixed(1)}px`);
  return `polygon(${edge.join(', ')}, 100% 100%, 0 100%)`;
}

/**
 * The letter: the last page of the journal, torn out, to be written on. The
 * live one is the form; the same, read-only (`copy`), is what folds when it is
 * sealed, so the paper never changes as it starts to move.
 */
function Letter({ values, set, missing = {}, copy: still = false, prefix, ringRef, hot, clip, step = REVIEW }) {
  // Where each part of the letter is in the writing of it: written, being written now, or not yet.
  const at = i => ({ 'data-state': still || i < step ? 'done' : i === step ? 'now' : 'later' });
  // (`after`: the punctuation that follows it, kept on its line.)
  const field = (name, label, props = {}, after = '') => (
    <span className="letter__field" data-missing={Boolean(missing[name])}>
      <input className="letter__input" id={`${prefix}-${name}`} name={name} aria-label={label} value={values[name]}
        readOnly={still} tabIndex={still ? -1 : undefined} autoComplete={still ? 'off' : props.autoComplete}
        onChange={event => set?.(name, event.target.value)} aria-invalid={Boolean(missing[name])} {...props} />
      {after}
      {missing[name] && <span className="letter__missing" role={still ? undefined : 'alert'}>{missing[name]}</span>}
    </span>
  );
  const range = rangeFor(values.kind);
  return (
    <div className="letter-wrap">
      <div className="letter" style={{ clipPath: clip }}>
        <span className="letter__margin" aria-hidden="true" />
        <p className="letter__date">{TODAY}</p>
        <p className="letter__line letter__dear">Dear Saad,</p>
        <p className="letter__line" {...at(0)}>My name is {field('name', 'Your name', { placeholder: 'your name', autoComplete: 'name' }, ',')}</p>
        <fieldset className="letter__kinds" data-missing={Boolean(missing.kind)} {...at(1)}>
          <legend className="letter__line">{CONTACT.lead}</legend>
          {CONTACT.kinds.map(({ label: kind }) => (
            <label className="letter__kind" key={kind}>
              <input type="radio" name={`${prefix}-kind`} value={kind} checked={values.kind === kind} disabled={still}
                onChange={() => set?.('kind', kind)} />
              <span>{kind}</span>
              {/* Circled by hand when chosen. */}
              <svg className="letter__circle" viewBox="0 0 120 44" preserveAspectRatio="none" aria-hidden="true">
                <path pathLength="1" d="M70 5 C 30 1, 4 10, 5 24 C 6 38, 40 42, 72 40 C 104 38, 118 28, 114 15 C 110 4, 84 2, 52 6" />
              </svg>
            </label>
          ))}
          {missing.kind && <span className="letter__missing" role={still ? undefined : 'alert'}>{missing.kind}</span>}
        </fieldset>
        {/* The budget: a figure written in as the reader slides it along a ruled scale, $1k to $10k. */}
        <p className="letter__line letter__budget-line" {...at(2)}>
          <label htmlFor={`${prefix}-budget`}>{BUDGET.lead}</label>{' '}
          <output className="letter__budget" htmlFor={`${prefix}-budget`} data-set={Boolean(values.budget)}>
            {values.budget ? money(values.budget) : '$ ———'}
          </output>.
        </p>
        <span className="letter__field letter__field--budget" data-missing={Boolean(missing.budget)} {...at(2)}>
          <input type="range" className="letter__range" id={`${prefix}-budget`} name="budget" min={range.min} max={range.max} step={range.step}
            value={values.budget || range.typical} disabled={still} tabIndex={still ? -1 : undefined} data-set={Boolean(values.budget)}
            aria-valuetext={values.budget ? `${money(values.budget)} US dollars` : 'not chosen yet'} aria-invalid={Boolean(missing.budget)}
            style={{ '--at': ((values.budget || range.typical) - range.min) / (range.max - range.min) }}
            onChange={event => set?.('budget', event.target.value)} />
          <span className="letter__scale" aria-hidden="true">
            <span>{short(range.min)}</span>
            <span>{short(range.max)}</span>
          </span>
          {missing.budget && <span className="letter__missing" role={still ? undefined : 'alert'}>{missing.budget}</span>}
        </span>
        <label className="letter__line" htmlFor={`${prefix}-idea`} {...at(3)}>Here’s the idea:</label>
        <span className="letter__field letter__field--idea" data-missing={Boolean(missing.idea)} {...at(3)}>
          <textarea className="letter__idea" id={`${prefix}-idea`} name="idea" rows={4} value={values.idea} readOnly={still}
            tabIndex={still ? -1 : undefined} placeholder="What it is, who it’s for, and when you’d like it live."
            onChange={event => set?.('idea', event.target.value)} aria-invalid={Boolean(missing.idea)} />
          {missing.idea && <span className="letter__missing" role={still ? undefined : 'alert'}>{missing.idea}</span>}
        </span>
        <p className="letter__line" {...at(4)}>Write back to me at {field('email', 'Your email', { type: 'email', placeholder: 'you@example.com', autoComplete: 'email', inputMode: 'email' }, '.')}</p>
        <div className="letter__foot" {...at(5)}>
          <p className="letter__sign">Yours,<span className="letter__signature">{values.name.trim() || ' '}</span></p>
          {/* Where the coin goes: a ring pressed into the paper, waiting for the seal. */}
          <div className="letter__seal" ref={ringRef} data-hot={hot} aria-hidden="true">
            <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" pathLength="1" /></svg>
            <span>seal here</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Their seal: their initials, their name and the day round the rim, in gold on wine (`rim`: an id for the rim's path). */
function Seal({ name, rim, className }) {
  const text = `${name.trim().toUpperCase().slice(0, 30)} · ${TODAY.toUpperCase()} · `;
  return (
    <span className={`seal ${className ?? ''}`} aria-hidden="true">
      <svg viewBox="0 0 100 100">
        <defs><path id={rim} d="M50 50 m-38.5 0 a38.5 38.5 0 1 1 77 0 a38.5 38.5 0 1 1 -77 0" /></defs>
        <circle className="seal__ring" cx="50" cy="50" r="31" />
        <text className="seal__rim"><textPath href={`#${rim}`} textLength="240" lengthAdjust="spacing">{text}</textPath></text>
        <text className="seal__initials" x="50" y="50" textAnchor="middle" dominantBaseline="central">{initialsOf(name)}</text>
      </svg>
    </span>
  );
}

/**
 * The contact: a few short questions, one to a screen, then the letter they make.
 *
 * Each question is set large on a single card; the answer goes in under it (a line to write on, four
 * projects to pick from, a budget slid to a figure, a few lines for the idea). Moving on, the question
 * lifts away into a blur and the next rises in, as words do across the site; a thin bar fills as it goes.
 * After the last, the whole of it is written out as the journal's last page, torn out, to read over;
 * sent, the page folds in half, an envelope comes up round it, the flap shuts, their seal is pressed into
 * it in gold, and off it flies: straight into Saad's Webflow Forms, through the page's own Form Block
 * (lib/webflowForm). It waits, hovering, until Webflow says it has it; if it cannot take it, the card says
 * so, and offers the letter as an email instead.
 */
export default function Contact() {
  const rootRef = useRef(null);
  const postRef = useRef(null);
  const formRef = useRef(null);
  const pageRef = useRef(null);
  const [values, setValues] = useState(EMPTY);
  const [missing, setMissing] = useState({});
  /** Which question is on the card (STEPS), or REVIEW once they are all answered. */
  const [step, setStep] = useState(0);
  /** Which way the last move went: 1 on, -1 back (the next question rises from below, or drops from above). */
  const [dir, setDir] = useState(1);
  /** 'write', 'sealing' (folding into the envelope, sent, and off), 'sent', or 'failed' (it could not be sent). */
  const [phase, setPhase] = useState('write');
  const [copied, setCopied] = useState(null);
  const clip = useMemo(() => tornEdge(), []);
  const letter = letterOf(values);
  const rim = useId(), stampRim = useId();

  /** Whether the reader has moved the budget themselves: until they do, it is each project's usual figure. */
  const touched = useRef(false);
  const set = (name, value) => {
    if (name === 'budget') touched.current = true;
    setValues(was => {
      if (name !== 'kind' || was.kind === value) return { ...was, [name]: value };
      // A new project: the budget moves with it, to the same place in that project's range (or its usual figure).
      const to = rangeFor(value);
      return { ...was, kind: value, budget: String(touched.current && was.budget ? carry(was.budget, rangeFor(was.kind), to) : to.typical) };
    });
    if (missing[name]) setMissing(({ [name]: _, ...rest }) => rest);
  };

  const go = to => { setDir(to > step ? 1 : -1); setStep(to); };

  /** The card shakes its head: this is not answered yet. The note is shown, and the answer taken to. */
  const refuse = problems => {
    setMissing(problems);
    const card = formRef.current?.querySelector('.ask__card');
    if (card && !reducedMotion) gsap.fromTo(card, { x: 0 }, { keyframes: [{ x: -9 }, { x: 8 }, { x: -5 }, { x: 3 }, { x: 0 }], duration: .45, ease: 'power1.inOut' });
  };

  /** On to the next question, if this one is answered; from the letter, send it. */
  const next = () => {
    if (phase !== 'write') return;
    if (step >= REVIEW) { send(); return; }
    const { key } = STEPS[step], problem = check(values)[key];
    if (problem) { refuse({ [key]: problem }); return; }
    go(step + 1);
  };
  const back = () => { if (phase === 'write' && step > 0) go(step - 1); };

  // The question now on the card takes the cursor (not on first load: the page is not to pull the reader to it).
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) { moved.current = true; return; }
    // A line to write on takes it; the projects and the budget are picked, not typed, so nothing is chosen for them.
    const target = formRef.current?.querySelector('.ask__control .ask__input');
    target?.focus({ preventScroll: true });
  }, [step]);

  // A project picked: a moment to see it chosen, and on to the budget.
  useEffect(() => {
    if (step !== 1 || !values.kind || phase !== 'write') return undefined;
    const timer = setTimeout(() => { setDir(1); setStep(was => (was === 1 ? 2 : was)); }, PICKED);
    return () => clearTimeout(timer);
  }, [values.kind]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Send it, if it is all there: the envelope, the seal, and off. */
  const send = () => {
    if (phase !== 'write') return;
    const problems = check(values);
    const first = STEPS.findIndex(({ key }) => problems[key]);
    if (first >= 0) { go(first); refuse({ [STEPS[first].key]: problems[STEPS[first].key] }); return; }
    setMissing({});
    setPhase('sealing');
  };

  // The sealing, once the folding copy of the page is in place over the letter. The letter is sent as it starts.
  useLayoutEffect(() => {
    if (phase !== 'sealing') return undefined;
    let live = true, outcome = null, waiting = false;
    const sending = sendThroughWebflow(CONTACT.form, letter.fields).then(
      () => { outcome = 'sent'; if (live && waiting) { gsap.killTweensOf(post, 'y'); timeline.play(); } },
      () => { outcome = 'failed'; if (live && (waiting || reducedMotion)) setPhase('failed'); },
    );
    if (reducedMotion) {
      sending.then(() => { if (live && outcome === 'sent') setPhase('sent'); });
      return () => { live = false; };
    }
    const post = postRef.current;
    const q = selector => post.querySelector(selector);
    const sheet = q('.post__sheet'), upper = q('.post__third--top'), lower = q('.post__third--bottom');
    const back = q('.post__env-back'), front = q('.post__env-front'), flap = q('.post__flap'), seal = q('.post__seal');
    // The copy is the letter's own size, in the letter's own place on the card.
    const page = formRef.current.querySelector('.letter-wrap');
    const pageBox = pageRef.current.getBoundingClientRect(), box = page.getBoundingClientRect();
    post.style.setProperty('--letter-h', `${box.height}px`);
    post.style.setProperty('--letter-top', `${box.top - pageBox.top}px`);
    post.style.setProperty('--letter-left', `${box.left - pageBox.left}px`);
    post.style.setProperty('--letter-w', `${box.width}px`);
    // Where the folded letter will sit: the middle third, brought up to the middle of the screen if it is far off it.
    const third = box.height / 3, middle = box.top + box.height / 2;
    const toCentre = gsap.utils.clamp(-box.height * .3, box.height * .3, window.innerHeight / 2 - middle);
    const timeline = gsap.timeline({ defaults: { ease: EASE.arrive }, onComplete: () => { remember(); setPhase('sent'); } });
    timeline
      // Lifted off the card, a little.
      .fromTo(sheet, { scale: 1, y: 0 }, { scale: .97, y: -6, duration: .5, ease: 'power2.out' }, 0)
      // Folded in three, as a letter is: the foot up, then the head down over it (each showing the paper's back as it turns).
      .to(lower, { rotateX: 180, z: 1, duration: .75, ease: 'power3.inOut' }, .3)
      .to(upper, { rotateX: -180, z: 2, duration: .75, ease: 'power3.inOut' }, .85)
      // The folded letter, a third of the height now, drawn toward the middle of the screen.
      .to(post, { y: toCentre, duration: .7, ease: 'power3.inOut' }, 1.15)
      // The envelope rises up behind it, its pocket in front, and the letter drops in.
      .fromTo([back, front, flap], { y: third * .9, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: .6, ease: 'power3.out', stagger: .04 }, 1.55)
      .to(sheet, { y: third * .1, scale: .9, duration: .5, ease: 'power2.inOut' }, 1.8)
      // The flap swings shut over it (in front of the letter from the moment it passes upright).
      .to(flap, { rotateX: 0, duration: .5, ease: 'power2.inOut' }, 2.2)
      .set(flap, { zIndex: 6 }, 2.45)
      // Their seal comes down out of the air, turning, and is pressed on: the envelope gives under it.
      .fromTo(seal, { scale: 2.2, rotation: -50, autoAlpha: 0 }, { scale: 1, rotation: 0, autoAlpha: 1, duration: .42, ease: 'power3.in' }, 2.6)
      .to(seal, { keyframes: [{ scaleX: 1.12, scaleY: .9 }, { scaleX: 1, scaleY: 1 }], duration: .35, ease: 'power2.out' }, 3.02)
      .to(post, { keyframes: [{ scale: .97 }, { scale: 1 }], duration: .35, ease: 'power2.out' }, 3.02)
      // Sealed. It goes once Webflow has the letter: if it has not said so yet, the envelope waits, hovering.
      .add(() => {
        if (outcome === 'sent') return;
        timeline.pause();
        if (outcome === 'failed') { remember(); setPhase('failed'); return; }
        waiting = true;
        gsap.to(post, { y: `-=8`, duration: .9, ease: 'sine.inOut', yoyo: true, repeat: -1 });
      }, 3.4)
      // A small hop, crouching first, then off in an arc to the top corner, turning, smaller and smaller, gone.
      .to(post, { y: '+=10', scaleY: .96, duration: .18, ease: 'power2.in' }, 3.42)
      .to(post, { y: '-=40', scaleY: 1, rotation: 4, duration: .3, ease: 'power2.out' }, 3.6)
      .to(post, { x: () => window.innerWidth * .6, duration: .9, ease: 'power2.in' }, 3.88)
      .to(post, { y: () => -window.innerHeight, rotation: -22, scale: .35, duration: .9, ease: 'power3.in' }, 3.88)
      .to(post, { autoAlpha: 0, duration: .25 }, 4.55);
    return () => { live = false; timeline.kill(); gsap.killTweensOf([post, sheet]); };
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // The card's height as the letter left it, so the card after it can grow or shrink to its own from there.
  const before = useRef(0);
  const remember = () => { before.current = pageRef.current?.offsetHeight ?? 0; };
  useLayoutEffect(() => {
    const page = pageRef.current;
    if (!page || !before.current || reducedMotion) { before.current = 0; return; }
    const to = page.offsetHeight, from = before.current;
    before.current = 0;
    if (Math.abs(to - from) < 2) return;
    gsap.fromTo(page, { height: from }, { height: to, duration: .8, ease: EASE.arrive, clearProps: 'height' });
    // Shrunk from the whole letter to a few lines, the card may have been left above the screen: brought back into view.
    if (phase === 'sent' || phase === 'failed') {
      const top = page.getBoundingClientRect().top;
      if (top < 90 || top > window.innerHeight * .6) scrollToY(window.scrollY + top - window.innerHeight * .25);
    }
  }, [phase]);

  /** Another letter: a fresh card. */
  const again = () => {
    remember();
    touched.current = false;
    setValues(EMPTY);
    setCopied(null);
    setDir(1);
    setStep(0);
    setPhase('write');
  };
  /** The same letter, back on the card, to be sent again. */
  const retry = () => { remember(); setCopied(null); setPhase('write'); };
  const copyLetter = async () => { if (await copy(`To: ${PERSON.email}\nSubject: ${letter.subject}\n\n${letter.body}`)) setCopied('letter'); };

  const question = STEPS[step];
  const range = rangeFor(values.kind);
  const rolled = useRolling(Number(values.budget) || range.typical);
  const at = (n => String(n).padStart(2, '0'));
  const control = () => {
    const note = question && missing[question.key]
      ? <p className="ask__note" role="alert">{missing[question.key]}</p> : null;
    switch (question?.key) {
      case 'name': return <>
        <input className="ask__input" name="name" aria-label="Your name" placeholder="Your name" autoComplete="name"
          value={values.name} onChange={event => set('name', event.target.value)} aria-invalid={Boolean(missing.name)} />{note}</>;
      case 'kind': return <>
        <div className="ask__choices" role="radiogroup" aria-label="What are we making?">
          {CONTACT.kinds.map(({ label }, i) => (
            <label className="ask__choice" key={label} data-on={values.kind === label}>
              <input type="radio" name="kind" value={label} checked={values.kind === label} onChange={() => set('kind', label)} />
              <span className="ask__choice-n">{at(i + 1)}</span>
              <span className="ask__choice-label">{label.replace(/^a /, '')}</span>
              <span className="ask__choice-mark" aria-hidden="true" />
            </label>
          ))}
        </div>{note}</>;
      case 'budget': {
        const value = Number(values.budget) || range.typical;
        const what = values.kind ? values.kind.replace(/^a /, '') : 'a project like yours';
        return <>
          <p className="ask__price">
            <span className="ask__price-what">{what} <button type="button" className="ask__change" onClick={() => go(1)}>change</button></span>
            <span className="ask__price-range">usually {money(range.min)} to {money(range.max)}</span>
          </p>
          <output className="ask__figure" htmlFor="ask-budget">{money(Math.round(rolled / 50) * 50 || value)}</output>
          <input type="range" className="ask__range" id="ask-budget" name="budget" min={range.min} max={range.max} step={range.step}
            value={value} style={{ '--at': (value - range.min) / (range.max - range.min) }}
            aria-label="Budget" aria-valuetext={`${money(value)} US dollars`}
            onChange={event => set('budget', event.target.value)} />
          <span className="ask__scale" aria-hidden="true"><span>{money(range.min)}</span><span>{money(range.max)}</span></span>{note}</>;
      }
      case 'idea': return <>
        <textarea className="ask__input ask__input--area" name="idea" rows={4} aria-label="The idea"
          placeholder="What it is, who it’s for, and when you’d like it live." value={values.idea}
          onChange={event => set('idea', event.target.value)} aria-invalid={Boolean(missing.idea)} />{note}</>;
      case 'email': return <>
        <input className="ask__input" name="email" type="email" inputMode="email" aria-label="Your email" placeholder="you@example.com" autoComplete="email"
          value={values.email} onChange={event => set('email', event.target.value)} aria-invalid={Boolean(missing.email)} />{note}</>;
      default: return null;
    }
  };

  const sealing = phase !== 'write';
  return (
    <section className="contact" id="contact" ref={rootRef} aria-labelledby="contact-title" data-phase={phase}>
      <div className="contact__body">
        <div className="contact__intro">
          <h2 className="contact__title" id="contact-title">{CONTACT.title}</h2>
          <p className="contact__lede">{CONTACT.lede}</p>
        </div>

        <div className="contact__desk">
          <div className="contact__page" ref={pageRef}>
            <form className="contact__form ask" ref={formRef} noValidate aria-label="A letter to Saad" inert={sealing ? '' : undefined}
              onSubmit={event => { event.preventDefault(); next(); }}>
              {/* How far along: a bar that fills, and the step named. */}
              <div className="ask__head">
                <span className="ask__count">{step < REVIEW ? <><b>{at(step + 1)}</b> of {at(STEPS.length)}</> : <b>Read it over</b>}</span>
                <span className="ask__bar" aria-hidden="true"><span style={{ '--p': Math.min(step, REVIEW) / REVIEW }} /></span>
                <span className="ask__step">{step < REVIEW ? question.label : 'Your letter'}</span>
              </div>

              {/* One question at a time: it rises in, from below going on, from above going back. */}
              <div className="ask__card" key={step} data-dir={dir} aria-live="polite">
                {step < REVIEW ? <>
                  <label className="ask__q" htmlFor={question.key === 'budget' ? 'ask-budget' : undefined}>{question.ask}</label>
                  <div className="ask__control">{control()}</div>
                </> : <>
                  <p className="ask__q">Here’s your letter.</p>
                  <p className="ask__sub">Read it over. Anything to change, go back; otherwise, send it and it comes straight to me.</p>
                  <div className="ask__letter"><Letter values={values} copy prefix="review" clip={clip} /></div>
                </>}
              </div>

              <div className="ask__foot">
                {step > 0
                  ? <button type="button" className="ask__back" onClick={back}><span aria-hidden="true">←</span> Back</button>
                  : <span className="ask__hint">Press <kbd>Enter</kbd> to go on</span>}
                <RingButton as="button" type="submit" className="ask__primary" motion arrow>{step < REVIEW ? 'Next' : 'Seal it and send'}</RingButton>
              </div>
            </form>

            {phase === 'sealing' && (
              <div className="contact__post" ref={postRef} aria-hidden="true">
                {/* The envelope's back, behind the folded letter, round its middle third. */}
                <div className="post__env-back" />
                {/* The letter in three: the head and the foot fold over the middle, each with the paper's back behind it. */}
                <div className="post__sheet">
                  {['top', 'middle', 'bottom'].map(part => (
                    <div className={`post__third post__third--${part}`} key={part}>
                      <div className="post__copy"><Letter values={values} copy prefix={`fold-${part}`} clip={clip} /></div>
                      {part !== 'middle' && <div className="post__back" />}
                    </div>
                  ))}
                </div>
                {/* The pocket in front, and the flap, with their seal at its tip once it is shut. */}
                <svg className="post__env-front" viewBox="0 0 100 60" preserveAspectRatio="none">
                  <path className="post__pocket post__pocket--side" d="M0 0 L50 33 L0 60 Z" />
                  <path className="post__pocket post__pocket--side" d="M100 0 L50 33 L100 60 Z" />
                  <path className="post__pocket post__pocket--foot" d="M0 60 L50 29 L100 60 Z" />
                </svg>
                <div className="post__flap">
                  <svg className="post__flap-out" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M0 0 H100 L50 100 Z" /></svg>
                  <svg className="post__flap-in" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M0 100 H100 L50 0 Z" /></svg>
                  <Seal name={values.name} rim={rim} className="post__seal" />
                </div>
              </div>
            )}

            {phase === 'sent' && (
              <div className="done" role="status">
                <Seal name={values.name} rim={stampRim} className="done__stamp" />
                <div className="done__copy">
                  <p className="done__label">Delivered · {TODAY}</p>
                  <p className="done__title" aria-label={CONTACT.sent.title}><Words text={CONTACT.sent.title} /></p>
                  <p className="done__text">{CONTACT.sent.text} <em>{values.email.trim()}</em>.</p>
                  <div className="done__actions">
                    <RingButton as="button" onClick={again}>Write another</RingButton>
                  </div>
                </div>
              </div>
            )}

            {phase === 'failed' && (
              <div className="done done--failed" role="alert">
                <div className="done__copy">
                  <p className="done__label">Not sent</p>
                  <p className="done__title" aria-label={CONTACT.failed.title}><Words text={CONTACT.failed.title} /></p>
                  <p className="done__text">{CONTACT.failed.text}</p>
                  <div className="done__actions">
                    <RingButton as="button" onClick={retry}>Try again</RingButton>
                    <RingButton href={letter.mailto} arrow>Send it by email</RingButton>
                    <RingButton as="button" onClick={copyLetter}>{copied === 'letter' ? 'Copied ✓' : 'Copy the letter'}</RingButton>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <Footer />
    </section>
  );
}
