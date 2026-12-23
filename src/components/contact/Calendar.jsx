import { useEffect, useMemo, useRef, useState } from 'react';
import { CONTACT } from '../../content/site.js';

const HOME = 'https://calendly.com';
/** How long Calendly's own "you are scheduled" is left up before the calendar closes (ms). */
const SEEN = 1800;

/** One of the page's colours as Calendly takes them: six hex digits, no #. */
function hex(token) {
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  probe.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  probe.fillRect(0, 0, 1, 1);
  return [...probe.getImageData(0, 0, 1, 1).data.slice(0, 3)].map(v => v.toString(16).padStart(2, '0')).join('');
}

/** Calendly's own page for the call, filled in with who they are and what they said (`a1`: its first question). */
export function calendlyFor({ name, email, brief }, embedded) {
  const url = new URL(CONTACT.call.link), put = (key, value) => value && url.searchParams.set(key, value);
  put('name', name.trim());
  put('email', email.trim());
  put('a1', brief.slice(0, 900));
  if (embedded) Object.entries({
    embed_type: 'Inline', embed_domain: window.location.hostname, hide_event_type_details: '1',
    background_color: hex('--ground'), text_color: hex('--ink'), primary_color: hex('--accent'),
  }).forEach(([key, value]) => put(key, value));
  return url.href;
}

/**
 * Saad's real Calendly, over the page: its own calendar, times, time zones and confirmation, so what is offered is always
 * what is free. `onBooked` once it says the call is made (its message to the page that holds it), a moment after the
 * reader has seen it say so; `onClose` closed without.
 */
export default function Calendar({ who, onBooked, onClose }) {
  const dialogRef = useRef(null), frameRef = useRef(null), done = useRef(false);
  const [ready, setReady] = useState(false);
  const src = useMemo(() => calendlyFor(who, true), []); // eslint-disable-line react-hooks/exhaustive-deps
  const latest = useRef({ onBooked, onClose });
  latest.current = { onBooked, onClose };
  const leave = () => { if (done.current) latest.current.onBooked(); else latest.current.onClose(); };

  useEffect(() => {
    const dialog = dialogRef.current;
    let timer = 0;
    if (!dialog.open) dialog.showModal();
    const heard = event => {
      if (event.origin !== HOME || event.source !== frameRef.current?.contentWindow) return;
      if (event.data?.event === 'calendly.event_type_viewed') setReady(true);
      if (event.data?.event !== 'calendly.event_scheduled' || done.current) return;
      done.current = true;
      timer = setTimeout(() => dialog.close(), SEEN);
    };
    window.addEventListener('message', heard);
    return () => { clearTimeout(timer); window.removeEventListener('message', heard); };
  }, []);

  return (
    <dialog className="calendar" ref={dialogRef} aria-label="Book a call with Saad" data-lenis-prevent=""
      onClose={leave} onClick={event => { if (event.target === dialogRef.current) dialogRef.current.close(); }}>
      <div className="calendar__sheet">
        <header className="calendar__head">
          <p>{CONTACT.call.minutes} minutes with Saad</p>
          <a className="contact__link" href={calendlyFor(who)} target="_blank" rel="noopener noreferrer">Open in Calendly</a>
          <button type="button" className="calendar__close" aria-label="Close the calendar" onClick={() => dialogRef.current.close()}>×</button>
        </header>
        <div className="calendar__body" data-ready={ready || undefined}>
          <p className="calendar__wait" role="status">{ready ? '' : 'Opening my calendar…'}</p>
          <iframe ref={frameRef} src={src} title="Calendly: pick a time" onLoad={() => setReady(true)} />
        </div>
      </div>
    </dialog>
  );
}
