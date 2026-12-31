# Saad Aziz: portfolio

My portfolio: an interactive 3D site, designed, modelled and coded by me. **[saad-aziz.vercel.app](https://saad-aziz.vercel.app/)**

[![The home page](public/preview.jpg)](https://saad-aziz.vercel.app/)

- The name on the first screen is a typeface drawn for this site, cut in 3D. The dot of its "i" is a coin, which leads the
  reader through the work, the about and the contact.
- It is day or night on the page as it is in Islamabad, until you pull the lamp's cord.
- The loader is drawn in its own thread where the browser allows it, so nothing the page does while loading makes it stutter.

## Built with

Three.js and GLSL, React, GSAP, Lenis and Vite. Hosted on Vercel.

## Run it

```sh
npm install
npm run dev      # http://localhost:5173
npm run build    # the production build, in dist/
npm run check    # the checks of the 3D geometry and motion
```

## Where things are

| Folder | What is in it |
| --- | --- |
| [`src/content/`](src/content) | Every word on the site, in `site.js` |
| [`src/components/`](src/components) | The page's sections and controls, each with its own styles |
| [`src/webgl/`](src/webgl) | The 3D: the hero, the stage (coin, book, ring), the shaders |
| [`src/brand/`](src/brand) | Colours, type and spacing; day and night |
| [`src/lib/`](src/lib) | Scroll, device, performance and other helpers |
| [`labs/`](labs) | Small 3D pieces on pages of their own: [New Year 2027](https://saad-aziz.vercel.app/labs/2027/) |
| [`api/`](api) | The function that emails the contact form |
| [`scripts/`](scripts) | Tools that make the assets, and the checks |
| [`docs/`](docs) | [The brand](docs/brand.md) and [the typeface](docs/saadi-font.md) |

## The contact form

Calls are booked in Calendly, opened over the page. Messages are emailed by `api/send.js` through
[Resend](https://resend.com). It reads these from the environment (in Vercel, or `.env.local`, which is not committed):

| Variable | What it is |
| --- | --- |
| `RESEND_API_KEY` | The Resend API key |
| `CONTACT_TO` | Optional: where messages go. By default, the address in `src/content/site.js` |
| `CONTACT_FROM` | Optional: the sender, once a domain is verified in Resend |

Without a key, the development server only reports that the message went. The calendar is always the real one.

## Making the assets

| Command | What it makes |
| --- | --- |
| `npm run font` | The SAADi typeface, and its outlines for the 3D word (needs Python and fontTools) |
| `npm run wordmark` | The outlines alone, from the typeface |
| `npm run coin:marks` | The coin's faces, from the logos in `src/assets/logos/brand` |
| `npm run loader:glyphs` | The loader's numerals |
| `npm run models` | Smaller 3D model files |
| `npm run previews` | The tall pictures of each project |
