import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The libraries go in chunks of their own, so a change to the site's code does
// not make a returning visitor download Three, React and GSAP again. They are
// fetched at the same moment as before (main.jsx's import of app/start.jsx).
const VENDOR = { three: 'three', react: 'react', 'react-dom': 'react', scheduler: 'react', gsap: 'gsap', lenis: 'gsap' };

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const m = id.match(/node_modules\/(?:\.pnpm\/[^/]+\/node_modules\/)?((?:@[^/]+\/)?[^/]+)/);
          return m ? VENDOR[m[1]] : undefined;
        },
      },
    },
  },
});
