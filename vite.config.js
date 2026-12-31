import { pathToFileURL } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// The libraries go in chunks of their own, so a change to the site's code does
// not make a returning visitor download Three, React and GSAP again. They are
// fetched at the same moment as before (main.jsx's import of app/start.jsx).
const VENDOR = { three: 'three', react: 'react', 'react-dom': 'react', scheduler: 'react', gsap: 'gsap', lenis: 'gsap' };

/**
 * The site's own function (api/send, which Vercel runs), run by the dev server too, with the keys in `.env.local`. With no
 * Resend key there it only says it went (it says so in the console), so the contact can be seen working. Development only.
 */
const functions = () => ({
  name: 'functions',
  apply: 'serve',
  configureServer(server) {
    Object.assign(process.env, loadEnv(server.config.mode, server.config.root, ['RESEND_', 'CONTACT_']));
    server.middlewares.use('/api', async (req, res, next) => {
      const name = req.url.split('?')[0].slice(1);
      if (name !== 'send') return next();
      let answer;
      if (!process.env.RESEND_API_KEY) {
        console.warn(`[api/${name}] no RESEND_API_KEY in .env.local: nothing was sent`);
        answer = Response.json({ ok: true, booked: false, briefed: true });
      } else {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const call = (await server.ssrLoadModule(`/api/${name}.js`))[req.method];
        answer = call
          ? await call(new Request(`http://${req.headers.host}/api${req.url}`, { method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined }))
          : new Response(null, { status: 405 });
      }
      res.statusCode = answer.status;
      answer.headers.forEach((value, key) => res.setHeader(key, value));
      res.end(Buffer.from(await answer.arrayBuffer()));
    });
  },
});

/** The privacy page waits for its script (day or night) before it is painted: the build drops `blocking`, so it is put back. */
const unflashed = () => ({
  name: 'unflashed',
  apply: 'build',
  transformIndexHtml: { order: 'post', handler: (html, { path }) => (path.startsWith('/privacy/') ? html.replace('<script type="module"', '<script type="module" blocking="render"') : html) },
});

/**
 * The site's words in the page as it is sent, for readers that run no scripts (src/content/pageText.js). Build only.
 * (Imported as it is used, not at the top: or the dev server would restart at every change to the content.)
 */
const readable = () => {
  let root;
  return {
    name: 'readable',
    apply: 'build',
    configResolved(config) { root = config.root; },
    transformIndexHtml: {
      order: 'pre',
      async handler(html, { path }) {
        if (path !== '/index.html') return html;
        const { pageText } = await import(pathToFileURL(`${root}/src/content/pageText.js`).href), empty = '<div id="root"></div>';
        if (!html.includes(empty)) throw new Error('index.html has no empty #root to put the page’s words in');
        return html.replace(empty, () => `<div id="root"><div class="page-text">${pageText()}</div></div>`);
      },
    },
  };
};

/**
 * The site's own files are asked for with the page, though they are only run once the loader is on the screen (main.jsx):
 * waiting for it costs no download time. So too the models the hero wears: found only once the site had started, they were
 * the last thing the loader waited for. Build only.
 */
const HERO_MODELS = ['straw_hat.glb', 'rope.glb'];
const early = () => ({
  name: 'early',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(html, { path, bundle }) {
      if (path !== '/index.html') return html;
      const chunks = Object.values(bundle).filter(f => f.type === 'chunk');
      const start = chunks.find(c => c.facadeModuleId?.endsWith('/src/app/start.jsx'));
      if (!start) throw new Error('no chunk for src/app/start.jsx to ask for early');
      const scripts = [start.fileName, ...start.imports], styles = new Set(chunks.filter(c => scripts.includes(c.fileName)).flatMap(c => [...(c.viteMetadata?.importedCss ?? [])]));
      const has = file => html.includes(`/${file}"`);
      const models = HERO_MODELS.map(name => {
        const file = Object.values(bundle).find(f => f.type === 'asset' && f.names.includes(name));
        if (!file) throw new Error(`no ${name} to ask for early`);
        return file.fileName;
      });
      return [
        ...scripts.filter(f => !has(f)).map(f => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, fetchpriority: 'low', href: `/${f}` }, injectTo: 'head' })),
        ...[...styles].filter(f => !has(f)).map(f => ({ tag: 'link', attrs: { rel: 'preload', as: 'style', crossorigin: true, href: `/${f}` }, injectTo: 'head' })),
        // (After the scripts: they come first.)
        ...models.map(f => ({ tag: 'link', attrs: { rel: 'preload', as: 'fetch', crossorigin: true, fetchpriority: 'low', href: `/${f}` }, injectTo: 'head' })),
      ];
    },
  },
});

/**
 * The first stylesheet (global.css, the tokens, the loader's) in the page itself, not in a file of its own: Safari runs the
 * page's script without waiting for one, and the loader, which reads its colours from it, came up black. Build only.
 */
const styled = () => ({
  name: 'styled',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler(html, { path, bundle }) {
      if (path !== '/index.html') return html;
      let put = 0;
      const out = html.replace(/<link rel="stylesheet"[^>]*href="\/([^"]+\.css)"[^>]*>/g, (link, file) => {
        const css = bundle[file]?.source;
        if (!css) return link;
        put += 1;
        return `<style>${String(css).trim().replaceAll('</', '<\\/')}</style>`;
      });
      if (!put) throw new Error('no first stylesheet to put in index.html');
      return out;
    },
  },
});

export default defineConfig({
  plugins: [react(), functions(), unflashed(), readable(), early(), styled()],
  build: {
    rollupOptions: {
      // (The site; the privacy page, a plain page of its own; and the New Year's greeting, /labs/2027/.)
      input: ['index.html', 'privacy/index.html', 'labs/2027/index.html'],
      output: {
        manualChunks(id) {
          const m = id.match(/node_modules\/(?:\.pnpm\/[^/]+\/node_modules\/)?((?:@[^/]+\/)?[^/]+)/);
          return m ? VENDOR[m[1]] : undefined;
        },
      },
    },
  },
});
