/**
 * What the visitor has seen of the site: each section opened and each prop played with,
 * by id. The iPad's note (`blog` in `src/resume/content.js`) ticks its boxes from this
 * and shows how much is left. Kept in `localStorage` like the theme (`theme.js`), so a
 * visitor who comes back finds their progress where they left it.
 */

const STORAGE_KEY = 'workplace.seen';

function read() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(value) ? value : [];
  } catch { return []; }
}

const seen = new Set(read());
const listeners = new Set();

export const hasSeen = (id) => seen.has(id);

/** Records `id` as seen; only the first time is news to the listeners. */
export function markSeen(id) {
  if (!id || seen.has(id)) return;
  seen.add(id);
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify([...seen])); } catch { /* private mode, or full */ }
  for (const listener of listeners) listener(id);
}

export function onSeen(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
