/**
 * POST /api/send: what the contact's form says, `{ name, email, kind, budget, idea, booked, trap }`, emailed to Saad through
 * Resend with the reader's address to reply to. `booked`: they have just booked a call too, in Calendly itself, which
 * sends its own email about it. `trap`: a field no person sees. Filled in, it is most likely a script's doing, but a
 * browser filling the form in by itself can do it too: so it is still sent, and says so, and nothing is ever lost unheard.
 */
import { CONTACT, PERSON } from '../src/content/site.js';

/** Something the page can act on: `code` is what it is told, `status` the HTTP status it is told with. */
class Problem extends Error {
  constructor(code, status = 502, detail = '') { super(detail || code); this.code = code; this.status = status; }
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const text = (value, most) => String(value ?? '').replace(/\r/g, '').trim().slice(0, most);
/** On one line: for what goes in a subject or a name, where a new line has no business. */
const line = (value, most) => text(value, most).replace(/\s+/g, ' ');

function read(body) {
  const letter = {
    name: line(body.name, 80), email: line(body.email, 160), kind: line(body.kind, 80),
    budget: line(body.budget, 40), idea: text(body.idea, 3000), booked: body.booked === true,
    doubtful: Boolean(text(body.trap, 200)),
  };
  if (!letter.name || !EMAIL.test(letter.email) || !CONTACT.kinds.some(kind => kind.label === letter.kind && kind.budgets.includes(letter.budget))) throw new Problem('invalid', 400);
  return letter;
}

/** Their words, set out to be read. */
const briefOf = letter => `${letter.idea ? `${letter.idea}\n\n` : ''}Project: ${letter.kind}\nBudget: ${letter.budget}`;

async function email(letter) {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Problem('no-mail', 503, 'RESEND_API_KEY is not set');
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.CONTACT_FROM || 'Portfolio <onboarding@resend.dev>',
      to: [process.env.CONTACT_TO || PERSON.email],
      reply_to: letter.email,
      subject: `${letter.doubtful ? '[Maybe spam] ' : ''}${letter.name}: ${letter.kind}${letter.booked ? ', call booked' : ''}`,
      text: `${letter.name} <${letter.email}>\n${letter.booked ? 'They have booked a call: the time is in Calendly’s own email.\n' : ''}\n${briefOf(letter)}\n${letter.doubtful ? '\n(A hidden field no person sees was filled in: a script, or a browser’s autofill.)\n' : ''}`,
    }),
    signal: AbortSignal.timeout(9000),
  });
  if (!response.ok) throw new Problem('mail', 502, `Resend ${response.status}: ${await response.text()}`);
}

/** A few a minute from any one address: enough for a person, not for a script. (Kept by each running copy.) */
const seen = new Map();
function tooMany(request) {
  const who = request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown', now = Date.now();
  if (seen.size > 500) seen.clear();
  const recent = (seen.get(who) ?? []).filter(at => now - at < 60000);
  seen.set(who, [...recent, now]);
  return recent.length >= 5;
}

export async function POST(request) {
  try {
    const origin = request.headers.get('origin');
    if (origin && new URL(origin).host !== request.headers.get('host')) throw new Problem('invalid', 403, 'Another site');
    if (tooMany(request)) throw new Problem('slow-down', 429);
    const body = await request.json().catch(() => { throw new Problem('invalid', 400); });
    const letter = read(body);
    await email(letter);
    return Response.json({ ok: true, booked: letter.booked, briefed: true });
  } catch (error) {
    console.error('[send]', error.message);
    return Response.json({ error: error.code ?? 'failed' }, { status: error.status ?? 502 });
  }
}
