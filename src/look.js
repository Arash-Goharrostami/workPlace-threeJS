/**
 * Which look the room is drawn in while it moves from the sketch theme to the Paralives
 * one (`docs/paralivesTheme.md`): `'sketch'`, flat paint plus ink (`sketch.js`), or
 * `'paralives'`. Both the dev server and the published site open in `'paralives'`.
 *
 * The props paint themselves as they load, so `sketchObject()` reads this at that
 * moment: the lab's compare view (`src/lab/main.js`) sets it before each of its two
 * loads of the same object. Not stored anywhere.
 *
 * On the dev server the room opens in the new look as a whole, and `/?look=sketch` opens
 * the old one: the props, the lights (`environment.js`), the renderer (`renderLook.js`)
 * and the ink (`main.js`) all follow this. A production build never reads the parameter,
 * so the published site is always on the Paralives look.
 */

const LOOKS = ['sketch', 'paralives'];

function startingLook() {
  if (!import.meta.env?.DEV || typeof window === 'undefined') return 'paralives';
  const asked = new URLSearchParams(window.location.search).get('look');
  return LOOKS.includes(asked) ? asked : 'paralives';
}

let look = startingLook();

// The page's own chrome follows the look as the room does: `paralivesUi.css` is scoped to
// `html[data-look="paralives"]`. The pages already have it from `<head>` (`vite.config.js`
// writes it before the first paint); set again here for the lab, which has no such
// script. Once, for the starting look — the lab's per-load switches below are for its
// props, not its page.
if (typeof document !== 'undefined') document.documentElement.dataset.look = look;

/** `'sketch'` or `'paralives'`. */
export function currentLook() {
  return look;
}

/** Sets the look for whatever loads from now on. */
export function setLook(value) {
  if (!LOOKS.includes(value)) throw new Error(`Unknown look "${value}"`);
  look = value;
}
