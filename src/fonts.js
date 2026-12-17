/**
 * Faces that live in `public/fonts/`, by name. Loaded on first use through the FontFace
 * API rather than a stylesheet, so nothing on the page has to mention them. A canvas
 * cannot wait for a font the way the DOM does, so whoever draws with one paints once and
 * again when `loadFace()` resolves — the résumé's pages (`resume/screen.js`) and the
 * phone's screen (`phoneScreen.js`) both do.
 *
 * Caveat is the handwriting on the room's canvases (the sticky notes, the wall story,
 * the Notes app). Nunito is also the page's own face: `index.html` and `error.html`
 * declare the same file in an `@font-face` for their chrome. If it is renamed, move all
 * three.
 */
const FACES = {
  Caveat: 'fonts/caveat.woff2',
  // The rounded sans the page's chrome is set in.
  Nunito: 'fonts/nunito.woff2',
};
const loaded = new Map();

/** Loads the face `name` once; resolves when it can be drawn with (or failed to load). */
export function loadFace(name) {
  if (!FACES[name]) return Promise.resolve();
  if (!loaded.has(name)) {
    const font = new FontFace(name, `url(${FACES[name]})`);
    loaded.set(
      name,
      font.load().then((f) => document.fonts.add(f)).catch((error) => {
        console.warn(`[fonts] "${name}" failed to load:`, error);
      })
    );
  }
  return loaded.get(name);
}
