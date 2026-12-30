/**
 * The site's words as plain HTML, for whoever reads the page without running it: AI crawlers, link unfurlers, a browser
 * with its scripts off. The build puts it in #root (vite.config.js), where React replaces it as the site starts; until
 * then it is not shown (index.html). It is made from site.js, so it says what the site says and nothing else.
 */
import { ABOUT, CONTACT, HERO, PERSON, WORK } from './site.js';

const safe = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const el = (tag, ...inside) => `<${tag}>${inside.join('')}</${tag}>`;
const say = (tag, text) => el(tag, safe(text));
const link = ({ label, href }) => `<a href="${safe(href)}">${safe(label)}</a>`;
const list = (items, of) => el('ul', ...items.map(item => el('li', of(item))));

export function pageText() {
  const { greeting, headline, offer } = HERO, { card, line, process, numbers, bench } = ABOUT;
  const project = ({ title, role, summary, tools, credit, href }) => el('article',
    el('h3', href ? link({ label: title, href }) : safe(title)),
    say('p', `${role}. ${summary}`),
    el('p', safe(`Made with ${tools.join(', ')}.`), credit ? ` With ${link(credit)}.` : ''));
  const stop = ({ year, where, role, place, text }) => el('li', say('h3', `${year}: ${role}, ${where} (${place})`), say('p', text));
  return el('main',
    el('header',
      say('h1', `${PERSON.name} (Saadi), ${PERSON.role.toLowerCase()}`),
      say('p', headline.join(' ')),
      say('p', `${greeting.before} ${greeting.lead} ${greeting.label}${greeting.after}`),
      say('p', `${offer.before} ${offer.lead} ${offer.label}`)),
    el('section', say('h2', 'Work'), ...WORK.projects.map(project)),
    el('section', say('h2', 'About'),
      say('p', card.lede), say('p', card.sides.engineer.text), say('p', card.sides.artist.text),
      list(numbers, ({ value, label }) => safe(`${value} ${label}`)),
      say('h2', card.called.label),
      ...card.called.quotes.map(({ text, by, from }) => el('blockquote', say('p', text), say('cite', from ? `${by}, ${from}` : by))),
      say('h2', line.title.join(' ')), say('p', line.lede), el('ol', ...line.stops.map(stop))),
    el('section', say('h2', process.kicker),
      el('ol', ...process.steps.map(({ title, text }) => el('li', say('h3', title), say('p', text)))), say('p', process.whole)),
    el('section', say('h2', bench.title), list(bench.items, ({ title, text }) => `${say('strong', title)}: ${safe(text)}`)),
    el('section', say('h2', CONTACT.title),
      list(CONTACT.kinds.filter(({ label }) => label !== 'Something else'), ({ label }) => safe(label)),
      el('p', link({ label: `Book a ${CONTACT.call.minutes} minute call`, href: CONTACT.call.link })),
      list([...PERSON.hire, ...PERSON.links].filter(({ href }) => href), link)));
}
