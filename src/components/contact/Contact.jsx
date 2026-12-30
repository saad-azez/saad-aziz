import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import gsap from 'gsap';
import { CONTACT, PERSON } from '../../content/site.js';
import { reducedMotion } from '../../brand/motion.js';
import { copy } from '../work/EmailCard.jsx';
import RingButton from '../ui/RingButton.jsx';
import Words from '../ui/Words.jsx';
import { scrollToY } from '../../lib/smoothScroll.js';
import { setSectionLanding } from '../../lib/sectionLink.js';
import { clamp } from '../../lib/math.js';
import { LITE } from '../../lib/device.js';
import Footer from './Footer.jsx';
import { useCoin } from './useCoin.js';
import Calendar from './Calendar.jsx';
import './Contact.css';

const EMPTY = { kind: '', budget: '', name: '', email: '', idea: '' };
const kindOf = label => CONTACT.kinds.find(item => item.label === label);
const budgetsFor = kind => kindOf(kind)?.budgets ?? CONTACT.budgets;
const isEmail = text => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.trim());
/** What must be answered: what is missing says so beside it. The rest is theirs to leave out. */
const NEEDED = {
  kind: { ok: values => Boolean(values.kind), note: 'Pick the closest one.' },
  budget: { ok: values => Boolean(values.budget), note: 'A rough figure is fine.' },
  name: { ok: values => Boolean(values.name.trim()), note: 'Your name, please.' },
  email: { ok: values => isEmail(values.email), note: 'An address I can reply to.' },
};
/** The questions, one at a time, and the answers each one takes. */
const STEPS = [
  { key: 'kind', fields: ['kind'] }, { key: 'budget', fields: ['budget'] }, { key: 'idea', fields: ['idea'] },
  { key: 'who', fields: ['name', 'email'] }, { key: 'start', fields: [] },
];
const LAST = STEPS.length - 1;
const problemsIn = (values, fields) => Object.fromEntries(fields.filter(key => NEEDED[key] && !NEEDED[key].ok(values)).map(key => [key, NEEDED[key].note]));
/** Once one of a few is picked, how long it is seen picked before the next question (ms). */
const PICKED = 380;
/**
 * The contact is laid under the ring's last screen, and stands still there while the ring shuts into the coin (`e`,
 * 0 → 1, a screen of scroll: JOIN) and a little longer (Contact.css .contact__hold). The form comes in over IN of it.
 */
/**
 * On a touch screen it does not stand still at all: it is page like any other, and scrolls in under the ring as that
 * shuts (Contact.css [data-loose]). Held (`position: sticky`) as a finger moves the page and the stage draws, Safari puts
 * it a frame late every other frame, and the whole form shook, 3 or 4 px. The coin shuts where its place will be as the
 * ring's scroll ends, and is taken along from there (DotStage joinPlace).
 */
const LOOSE = LITE && !reducedMotion;
/** How far down the screen is clear of the clock (px). */
const CLEAR = 100;
const IN = [.6, .95], HELD = LOOSE ? 1.1 : 1.35, LANDS = LOOSE ? HELD : 1.12;
/** What the project is, in a few lines. */
const briefOf = ({ idea, kind, budget }) => `${idea.trim() ? `${idea.trim()}\n\n` : ''}Project: ${kind}\nBudget: ${budget}`;
/** The whole of it written out, for the email it becomes if it cannot be sent from here. */
function letterOf(values) {
  const name = values.name.trim();
  const subject = `${name}: ${values.kind || 'a project'}`;
  const body = `Hi Saad,\n\n${briefOf(values)}\n\n${name}\n${values.email.trim()}`;
  return { subject, body, mailto: `mailto:${PERSON.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}` };
}
/**
 * The contact: one question at a time, and the coin beside it.
 *
 * What they need and roughly what for, each a tap that brings the next; a few words, if they like; who they are; and
 * last, a time to talk, if they like (Calendar: Saad's own Calendly). The coin is their idea: it lies in pieces, and each
 * answer puts one back, so that it is whole once all that is needed is told (useCoin). It goes to /api/send, which emails it to Saad; heard to have gone, the
 * coin is tossed into the straw hat in the footer. If it cannot go, the form says so and offers it as an email instead.
 */
export default function Contact() {
  const rootRef = useRef(null), holdRef = useRef(null), pinRef = useRef(null), headRef = useRef(null), formRef = useRef(null), proxyRef = useRef(null), stillRef = useRef(null), hatRef = useRef(null), doneRef = useRef(null);
  const [values, setValues] = useState(EMPTY);
  /** The question asked, and which way it was come to: 1 on, -1 back, 0 neither. */
  const [{ step, way }, setAt] = useState({ step: 0, way: 0 });
  const [missing, setMissing] = useState({});
  /** 'write', 'sending' (the coin spinning, until it is heard to have gone), 'tossing', 'sent', or 'failed'. */
  const [phase, setPhase] = useState('write');
  /** What came of it: `{ booked, briefed }`; or, failed, the reason. */
  const [outcome, setOutcome] = useState(null);
  const [copied, setCopied] = useState(false);
  /** Calendly open over the page; and whether they have booked a call in it. */
  const [calendar, setCalendar] = useState(false), booked = useRef(false);
  /** The last form done with, its message going, as the coin comes back for another. */
  const [leaving, setLeaving] = useState(false), [another, setAnother] = useState(false);
  /** A field no person sees (api/send). */
  const trap = useRef(null);

  const letter = letterOf(values);

  /** Where the contact stands still: from `top`, for `held` px of scroll. (Nowhere, for a reader who asked for less motion.) */
  const stand = () => ({ top: rootRef.current.getBoundingClientRect().top + window.scrollY, held: holdRef.current.offsetHeight - pinRef.current.offsetHeight });
  /** The page's scroll with the form in, and the coin beside it. */
  const homeY = () => { const { top, held } = stand(); return top + held * LANDS / HELD; };
  const coin = useCoin({ proxyRef, stillRef, hatRef, homeY });

  // The form comes in as the ring shuts, and goes out again on the way up. (On a touch screen the page's own scroll does that.)
  useEffect(() => {
    const pin = pinRef.current;
    let frame = 0;
    const run = () => {
      frame = 0;
      if (LOOSE) return;
      const { top, held } = stand(), e = held < 1 ? 1 : (window.scrollY - top) / held * HELD, t = clamp((e - IN[0]) / (IN[1] - IN[0]), 0, 1);
      pin.style.setProperty('--in', (t * t * (3 - 2 * t)).toFixed(4));
      pin.toggleAttribute('data-live', t > .5);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(run); };
    // (Come to with the keyboard before it is in: brought in.)
    const onFocus = () => { if (!LOOSE && !pin.hasAttribute('data-live')) scrollToY(homeY(), { immediate: reducedMotion }); };
    run();
    setSectionLanding('contact', homeY);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    pin.addEventListener('focusin', onFocus);
    return () => {
      cancelAnimationFrame(frame);
      setSectionLanding('contact', null);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      pin.removeEventListener('focusin', onFocus);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // A piece of the coin put back for each question answered.
  useEffect(() => { coin.have(step); }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  const next = useRef(0);
  useEffect(() => () => clearTimeout(next.current), []);
  /** On, or back, to question `to`. */
  const go = to => {
    clearTimeout(next.current);
    if (to === step) return;
    setMissing({});
    setAt({ step: to, way: Math.sign(to - step) });
  };
  // The new question to hand: its first line to write on, or, with no line (or a keyboard to come up over it), the question.
  useEffect(() => {
    if (!way) return;
    const line = window.matchMedia('(pointer: fine)').matches && formRef.current?.querySelector('.input');
    (line || headRef.current)?.focus({ preventScroll: true });
    // (Its card gone up under the clock, from writing on the last one over a phone's keyboard: brought back down clear of it.)
    const top = formRef.current?.getBoundingClientRect().top;
    if (LOOSE && top < CLEAR) scrollToY(window.scrollY + top - CLEAR);
  }, [step, way]);

  const set = (name, value) => {
    setValues(was => {
      const next = { ...was, [name]: value };
      // (Another kind of project, with other figures: the one picked stands only if it is still among them.)
      if (name === 'kind' && was.budget && !budgetsFor(value).includes(was.budget)) next.budget = '';
      return next;
    });
    if (missing[name]) setMissing(({ [name]: _, ...rest }) => rest);
  };

  // The coin leaning toward the pointer, anywhere over the contact.
  useEffect(() => {
    const root = rootRef.current;
    const lean = event => { if (event.pointerType !== 'touch') coin.lean(event.clientX / window.innerWidth * 2 - 1, event.clientY / window.innerHeight * 2 - 1); };
    const back = () => coin.lean();
    root.addEventListener('pointermove', lean, { passive: true });
    root.addEventListener('pointerleave', back);
    return () => { root.removeEventListener('pointermove', lean); root.removeEventListener('pointerleave', back); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** What is wrong said beside it, and the first of it brought to hand. */
  const refuse = problems => {
    setMissing(problems);
    const field = formRef.current?.querySelector(`[data-field="${Object.keys(problems)[0]}"]`);
    if (!field) return;
    field.querySelector('input, textarea, button')?.focus({ preventScroll: true });
    const { top, bottom } = field.getBoundingClientRect();
    if (top < 110 || bottom > window.innerHeight) scrollToY(window.scrollY + top - window.innerHeight * .3, { immediate: reducedMotion });
    if (!reducedMotion) gsap.fromTo(field, { x: 0 }, { keyframes: [{ x: -7 }, { x: 6 }, { x: -3 }, { x: 0 }], duration: .4, ease: 'power1.inOut' });
  };

  /** This question answered: on to the next, or, the last, sent. */
  const proceed = () => {
    if (phase !== 'write') return;
    const problems = problemsIn(values, STEPS[step].fields);
    if (Object.keys(problems).length) refuse(problems);
    else if (step < LAST) go(step + 1);
    else send();
  };
  /** One of a few picked, which is the whole answer: seen, then on. */
  const pick = (name, value) => {
    set(name, value);
    clearTimeout(next.current);
    next.current = setTimeout(() => go(step + 1), PICKED);
  };

  /** Send it: the coin spun until it is heard to have gone, and only then tossed. */
  const send = async () => {
    if (phase !== 'write') return;
    const open = STEPS.findIndex(({ fields }) => Object.keys(problemsIn(values, fields)).length);
    if (open >= 0) { go(open); return; }
    setMissing({});
    setPhase('sending');
    coin.wait();
    let answer;
    try {
      const response = await fetch('/api/send', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(30000),
        body: JSON.stringify({ ...values, booked: booked.current, trap: trap.current?.value ?? '' }),
      });
      answer = await response.json();
    } catch { answer = { error: 'failed' }; }
    // (The call is booked, in Calendly, whatever came of the rest: it says so, and what did not go is offered as an email.)
    if (!answer.ok && booked.current) answer = { ok: true, booked: true, briefed: false };
    if (answer.ok) {
      setOutcome(answer);
      setPhase('tossing');
      coin.toss(() => setPhase('sent'));
      return;
    }
    coin.settle();
    setOutcome(answer);
    setPhase('failed');
  };

  // Gone: what came of it, brought into view over the hat. The coin is in the hat for as long as the page is here or
  // below, and comes back out of it as the reader goes back up.
  useEffect(() => {
    if (phase !== 'sent') return;
    const top = doneRef.current.getBoundingClientRect().top, want = Math.max(110, window.innerHeight * .16), y = window.scrollY + top - want;
    const moves = top < want || top > window.innerHeight * .5;
    coin.keep(moves ? Math.min(y, window.scrollY) : window.scrollY);
    if (moves) scrollToY(y, { immediate: reducedMotion });
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * Another: the message goes as the coin comes up out of the hat (or stands where it is), and only then, as it sets off
   * for its place, is the form there again.
   */
  const again = () => {
    if (leaving) return;
    setLeaving(true);
    coin.fresh(() => flushSync(() => {
      booked.current = false;
      setValues(EMPTY);
      setOutcome(null);
      setCopied(false);
      setAt({ step: 0, way: 0 });
      setLeaving(false);
      setAnother(true);
      setPhase('write');
    }));
  };
  /** Booked in Calendly, which was the last of it: the rest sent after it. */
  const scheduled = () => { setCalendar(false); booked.current = true; send(); };
  const retry = () => { setCopied(false); setOutcome(null); setPhase('write'); };
  const copyLetter = async () => { if (await copy(`To: ${PERSON.email}\nSubject: ${letter.subject}\n\n${letter.body}`)) setCopied(true); };

  const note = key => missing[key] && <span className="field__note" id={`contact-${key}-note`} role="alert">{missing[key]}</span>;
  const told = key => ({ 'aria-invalid': Boolean(missing[key]), 'aria-describedby': missing[key] ? `contact-${key}-note` : undefined });
  /** The few answers to a question, one to be picked. Picked with a tap, that is the answer; with the keys, Next is. */
  const choices = (name, list) => (
    <div className="choices" role="radiogroup" aria-labelledby="contact-title" data-field={name}>
      {list.map(value => (
        <label className="choice" key={value} onClick={event => { if (event.target.tagName !== 'INPUT') pick(name, value); }}>
          <input type="radio" name={name} value={value} checked={values[name] === value} onChange={() => set(name, value)} />
          <span className="choice__mark" aria-hidden="true" />{value}
        </label>
      ))}
      {note(name)}
    </div>
  );
  const ask = {
    kind: () => choices('kind', CONTACT.kinds.map(item => item.label)),
    budget: () => choices('budget', budgetsFor(values.kind)),
    idea: () => (
      <div className="field" data-field="idea">
        <label htmlFor="contact-idea">About the project <small>Optional</small></label>
        <textarea className="input" id="contact-idea" name="idea" rows={4} maxLength={3000} placeholder="A link, a deadline, a rough idea" value={values.idea}
          onChange={event => set('idea', event.target.value)} />
      </div>
    ),
    who: () => <>
      <div className="field" data-field="name">
        <label htmlFor="contact-name">Your name {note('name')}</label>
        <input className="input" id="contact-name" name="name" autoComplete="name" maxLength={80} placeholder="Maya Chen" value={values.name}
          onChange={event => set('name', event.target.value)} {...told('name')} />
      </div>
      <div className="field" data-field="email">
        <label htmlFor="contact-email">Email address {note('email')}</label>
        <input className="input" id="contact-email" name="email" type="email" inputMode="email" autoComplete="email" maxLength={160} placeholder="you@company.com" value={values.email}
          onChange={event => set('email', event.target.value)} {...told('email')} />
      </div>
    </>,
    start: () => (
      <div className="field" data-field="start">
        <p className="field__text">Book a call and we’ll go through it together, or just send this and I’ll write back.</p>
        <button type="button" className="book" onClick={() => setCalendar(true)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h16M8 3v4M16 3v4M5.5 5h13A1.5 1.5 0 0 1 20 6.5v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-12A1.5 1.5 0 0 1 5.5 5Z" /></svg>
          <span><strong>Pick a time for a call</strong><small>{CONTACT.call.minutes} minutes, live from my Calendly</small></span>
          <span className="book__arrow" aria-hidden="true">→</span>
        </button>
        <p className="field__fine">I only use your details to reply to you. <a className="contact__link" href="/privacy/" target="_blank" rel="noopener">Privacy</a></p>
      </div>
    ),
  };
  const onward = step === LAST ? 'Send without a call' : step === 2 && !values.idea.trim() ? 'Skip' : 'Next';
  const saying = CONTACT.coin[phase === 'write' ? step : LAST];

  const busy = phase === 'sending' || phase === 'tossing';
  const met = Boolean(outcome?.booked);

  return (
    <section className="contact" id="contact" ref={rootRef} aria-label={CONTACT.label} data-phase={phase} data-leaving={leaving || undefined} data-loose={LOOSE || undefined} style={{ '--held': `${HELD * 100}vh` }}>
      <div className="contact__hold" ref={holdRef}>
        <div className="contact__pin" ref={pinRef}>
        <div className="contact__desk">
          {(phase === 'write' || busy) && (
            <form className="contact__form" data-another={another || undefined} ref={formRef} noValidate aria-label="Write to Saad" inert={busy ? '' : undefined}
              onSubmit={event => { event.preventDefault(); proceed(); }}>
              <header className="contact__head">
                <h2 className="contact__name">{CONTACT.title}</h2>
                <p className="contact__count">Step {step + 1} of {STEPS.length}</p>
                <div className="contact__bar" aria-hidden="true">{STEPS.map(({ key }, i) => <span key={key} data-on={i <= step ? '' : undefined} />)}</div>
              </header>
              <div className="ask" key={step} data-way={way}>
                <h3 className="contact__title" id="contact-title" ref={headRef} tabIndex={-1}>{CONTACT.asks[STEPS[step].key]}</h3>
                {ask[STEPS[step].key]()}
              </div>
              <footer className="contact__foot">
                {step > 0 && <button type="button" className="contact__back" onClick={() => go(step - 1)}><span aria-hidden="true">←</span> Back</button>}
                <RingButton as="button" type="submit" className="contact__send">{busy ? 'Sending' : onward}<span aria-hidden="true">{step === LAST ? '↗' : '→'}</span></RingButton>
              </footer>
              {/* (Named as nothing a browser or a password manager knows to fill in: api/send.) */}
              <input className="contact__trap" ref={trap} type="text" name="hat-lining" tabIndex={-1} autoComplete="off" aria-hidden="true"
                data-1p-ignore="" data-lpignore="true" data-bwignore="" data-form-type="other" />
            </form>
          )}

          {phase === 'sent' && (
            <div className="done" role="status" ref={doneRef} inert={leaving ? '' : undefined}>
              <p className="done__title" aria-label={met ? CONTACT.sent.booked.title : CONTACT.sent.title}><Words text={met ? CONTACT.sent.booked.title : CONTACT.sent.title} /></p>
              <p className="done__text">{met ? CONTACT.sent.booked.text : CONTACT.sent.text} <em>{values.email.trim()}</em>.
                {!outcome.briefed && <> What you wrote didn’t come through with it, though: <a className="contact__link" href={letter.mailto}>email it to me</a>?</>}</p>
              <div className="done__actions"><RingButton as="button" onClick={again}>Send another</RingButton></div>
            </div>
          )}

          {phase === 'failed' && (
            <div className="done" role="alert">
              <p className="done__title" aria-label={CONTACT.failed.title}><Words text={CONTACT.failed.title} /></p>
              <p className="done__text">{CONTACT.failed.text}
</p>
              <div className="done__actions">
                <RingButton as="button" onClick={retry}>Try again</RingButton>
                <RingButton href={letter.mailto} arrow>Send it by email</RingButton>
                <RingButton as="button" onClick={copyLetter}>{copied ? 'Copied ✓' : 'Copy it'}</RingButton>
              </div>
            </div>
          )}
        </div>

        {/* The coin's place: the stage draws it over this (useCoin); and what it stands for. It says nothing the form does not. */}
        <div className="contact__side" aria-hidden="true">
          <div className="contact__coin" ref={proxyRef}>{LOOSE && <canvas className="contact__still" ref={stillRef} />}</div>
          <p className="contact__saying" key={saying}>{saying}</p>
        </div>
      </div>
      </div>

      {calendar && <Calendar who={{ name: values.name, email: values.email, brief: briefOf(values) }} onBooked={scheduled} onClose={() => setCalendar(false)} />}

      <Footer hatRef={hatRef} />
    </section>
  );
}
