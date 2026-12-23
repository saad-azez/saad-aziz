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

export default defineConfig({
  plugins: [react(), functions(), unflashed()],
  build: {
    rollupOptions: {
      // (The site, and the privacy page, which is a plain page of its own: /privacy/.)
      input: ['index.html', 'privacy/index.html'],
      output: {
        manualChunks(id) {
          const m = id.match(/node_modules\/(?:\.pnpm\/[^/]+\/node_modules\/)?((?:@[^/]+\/)?[^/]+)/);
          return m ? VENDOR[m[1]] : undefined;
        },
      },
    },
  },
});
