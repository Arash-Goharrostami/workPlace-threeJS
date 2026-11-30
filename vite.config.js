import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { paletteCss } from './src/palette.js';

// The release the wall signs off with (`src/wallStory.js`): the version `deploy.sh`
// has just raised, and the day it was built, e.g. "2 October 2026".
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const buildDate = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

// The theme's colours (`src/palette.js`) written into each page's `<!-- palette -->`
// as CSS custom properties, so the chrome has them before its first paint.
//
// The look (`src/look.js`) is written into `<!-- look -->` as `<html data-look>` for the
// same reason: the chrome's Paralives rules are scoped to it, and set from the module it
// arrived only after the sketch chrome had painted. It mirrors `startingLook()`: on the
// dev server `?look=`, else the new look; a build is always the new look.
const lookScript = (dev) =>
  dev
    ? `<script>(function () { var look = new URLSearchParams(location.search).get('look'); document.documentElement.dataset.look = look === 'sketch' || look === 'paralives' ? look : 'paralives'; })();</script>`
    : `<script>document.documentElement.dataset.look = 'paralives';</script>`;

const palette = {
  name: 'palette',
  transformIndexHtml: (html, ctx) =>
    html
      .replace('<!-- palette -->', `<style>${paletteCss()}</style>`)
      .replace('<!-- look -->', lookScript(Boolean(ctx.server))),
};

export default defineConfig({
  plugins: [palette],
  // Relative base so the production build works from any static host or subpath.
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(version),
    __BUILD_DATE__: JSON.stringify(buildDate),
  },
  server: { open: false },
  build: {
    // Transpiled down for the iOS 14/15 Safari and older Android Chrome the room
    // still has to open on — newer syntax there is a parse error and a black page.
    target: ['es2019', 'safari13', 'chrome80'],
    rollupOptions: {
      // Two pages: the room, and the error document the bucket serves in its place.
      input: { main: 'index.html', error: 'error.html' },
    },
  },
});
