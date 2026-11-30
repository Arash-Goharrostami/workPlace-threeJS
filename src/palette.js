/**
 * The Paralives theme's colours, in one place for the scene and the page alike (see
 * `docs/paralivesStyle.md`). The game's palette, cooled: misty whites, a blue-grey wall,
 * greyed oak and pastels pulled toward blue, with a blue accent; the darkest colour
 * anywhere is `cocoa`, now the previous theme's slate navy rather than brown. The warm,
 * yellow version pulled the whole room orange. The names are the old ones (`cream`,
 * `honey`, `butter`…) so their uses did not have to move; read them as roles.
 *
 * `BASE` holds what an object is painted. `LIGHT` and `DARK` hold what changes with
 * `theme.js`: the paper outside the room, the chrome's cards and text, and the lights —
 * the light theme a touch warm, the dark one cool and blue. `THEME_TINT` moves every
 * object's colour with the theme the same way (`paralivesMaterial.js`).
 *
 * The page gets the same values as CSS custom properties, `--p-<name>` (and each as an
 * `r, g, b` triplet, `--p-<name>-rgb`, for a see-through shade of it), written into
 * each HTML page's `<head>` at build time by the plugin in `vite.config.js`
 * (`paletteCss()`), so the chrome has them before its first paint.
 *
 * This module imports nothing, so the Vite config can load it under Node.
 */

/** Object colours. */
export const BASE = {
  // Trim, paper and cards: a white with a little blue in it, and its shade.
  cream: 0xe8ebef,
  creamDeep: 0xd3d9e2,
  // The walls: a mid blue-grey, toward the previous theme's navy.
  wall: 0x7f8ba3,
  // The floor's boards (greyed oak), their joints, and the dark wood of the desk.
  honey: 0xa8977f,
  honeyDeep: 0x86765f,
  walnut: 0x66534a,
  // The accent, a soft blue (no green anywhere): as it is, pressed (and as text on
  // light cards), and as a wash.
  blue: 0x7f9cc6,
  blueDeep: 0x5b79a8,
  blueSoft: 0xd6e0ef,
  // The desk mats' felt: a neutral mid grey, no blue in it.
  felt: 0x5f6166,
  // The mouse mat: a lighter grey felt than the keyboard mat's.
  feltLight: 0x8b8d92,
  // The rug: a solid mid grey, between the felt and the mouse mat — light enough to give
  // the lamp's spill back at night (0x4a4c51 swallowed it).
  rug: 0x6e7075,
  // The props' pastels, cooled.
  terracotta: 0xb98079,
  dustyBlue: 0x7b93b3,
  butter: 0xe2dfcf,
  lavender: 0xa7a2cb,
  rose: 0xcc9ea4,
  // The Apple finishes, as they are: aluminium and space grey.
  silver: 0xc3c8cf,
  spaceGrey: 0x5f646e,
  // The office chair: neutral near-blacks with no blue in them, the frame and the mesh.
  charcoal: 0x2f3134,
  charcoalSoft: 0x45474b,
  // The darkest colour in the room: slate navy.
  cocoa: 0x323848,
};

/** Day: the paper, the chrome and the lights in the light theme, a touch warm. */
export const LIGHT = {
  paper: 0xf2f1ee,
  card: 0xfbfaf7,
  cardHover: 0xefede8,
  ink: 0x2e3442,
  inkDim: 0x596071,
  inkFaint: 0x8a90a0,
  // A step lighter than `blueDeep`, still holding cream text on the Start pill.
  accent: 0x6f92c8,
  // The tint of every shadow, in the room and under a card: a blue slate, not black.
  shadow: 0x4b536a,
  // White sun with the faintest warmth; a cool sky; a neutral bounce off the floor.
  keyLight: 0xfff4e6,
  skyLight: 0xdde6f2,
  groundLight: 0xd6d5d2,
  lampLight: 0xffe8cc,
};

/** The evening: the room lit by its own lamps, the chrome a deep cool navy. */
export const DARK = {
  paper: 0x1d2231,
  card: 0x293043,
  cardHover: 0x333b50,
  ink: 0xe5e9f1,
  inkDim: 0xb7bfcf,
  inkFaint: 0x8890a4,
  // The blue a step darker by night, with the light ink on it (`paralivesUi.css`).
  accent: 0x5878ad,
  shadow: 0x10141e,
  // Only a faint blue dusk through the window; the lamps do the lighting.
  keyLight: 0x8c98d0,
  skyLight: 0x333c58,
  groundLight: 0x1f2535,
  // The lamps: a warm white, only a hint of warmth (0xffe0bd read too yellow).
  lampLight: 0xfff4e8,
};

/**
 * Every object's colour times this, by theme (linear RGB): a touch warm by day; darker
 * and bluer at night. Faded with the theme (`paralivesMaterial.js`). Not in the CSS.
 */
export const THEME_TINT = {
  light: [1.03, 1.0, 0.96],
  dark: [0.88, 0.92, 1.0],
};

/** The colours in force for `theme` (`'light'` or `'dark'`, as `currentTheme()` says). */
export function paletteFor(theme) {
  return { ...BASE, ...(theme === 'dark' ? DARK : LIGHT) };
}

function hex(value) {
  return `#${value.toString(16).padStart(6, '0')}`;
}

/** `blueDeep` → `--p-blue-deep`. */
function cssName(key) {
  return `--p-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
}

/** `0x6b5a78` → `107, 90, 120`: for `rgba(var(--p-shadow-rgb), .2)`, which works where `color-mix()` does not. */
function rgb(value) {
  return `${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}`;
}

function declarations(colours) {
  return Object.entries(colours)
    .map(([key, value]) => `${cssName(key)}: ${hex(value)}; ${cssName(key)}-rgb: ${rgb(value)};`)
    .join(' ');
}

/**
 * The palette as CSS: every token on `:root` in the light theme, and the ones that
 * change on `html[data-theme="dark"]`, the attribute the pages already switch on.
 */
export function paletteCss() {
  return `:root { ${declarations(paletteFor('light'))} }\n`
    + `html[data-theme="dark"] { ${declarations(DARK)} }`;
}
