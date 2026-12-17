/**
 * The Paralives theme's colours, in one place for the scene and the page alike (see
 * `docs/paralivesStyle.md`). The game's palette, cooled: misty whites, a blue-grey wall,
 * greyed oak and pastels pulled toward blue; the darkest colour in the room is `cocoa`,
 * the previous theme's slate navy. The names are the old ones (`cream`, `honey`,
 * `butter`…) so their uses did not have to move; read them as roles.
 *
 * `BASE` holds what an object is painted. `LIGHT` and `DARK` hold what changes with
 * `theme.js` — the paper outside the room, the chrome, the screens' accent and the
 * lights — in the brand palette: Black #05080B, Slate #0E1A24, Cyan #00B4F0 and White,
 * an icy paper by day and black and slate by night. `THEME_TINT` moves every object's
 * colour with the theme (`paralivesMaterial.js`).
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
  // The old UI accent, a soft blue; still the chair's fabric (`materialRecipes.js`).
  // The UI and the screens take `accent` from `LIGHT`/`DARK` now.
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

/** Day: a pale icy paper, white cards, black ink and the cyan accent. */
export const LIGHT = {
  paper: 0xeaf6fd,
  card: 0xffffff,
  cardHover: 0xe3f5fc,
  ink: 0x05080b,
  inkDim: 0x3a4a58,
  inkFaint: 0x5f6f7c,
  // Cyan, as a fill (Start, a lit button, the bar); text on it is `onAccent`, black.
  accent: 0x00b4f0,
  // Cyan as text on white is 2.4:1, so text in the accent takes this darker cyan (5.5:1).
  accentInk: 0x00709c,
  onAccent: 0x05080b,
  // The tint of every shadow, in the room and under a card: slate, lightened. The room
  // uses only its hue (`paralivesMaterial.js`), and the brand's own slate went too blue.
  shadow: 0x4a5a68,
  // White sun; an icy sky; a neutral cool bounce off the floor.
  keyLight: 0xffffff,
  skyLight: 0xd9f1fc,
  groundLight: 0xd3d8dc,
  lampLight: 0xf4f9ff,
};

/** The evening: the room lit by its own lamps, the chrome black and slate. */
export const DARK = {
  paper: 0x05080b,
  card: 0x0e1a24,
  cardHover: 0x16283a,
  ink: 0xffffff,
  inkDim: 0xc5d3de,
  inkFaint: 0x7d8fa0,
  // The same cyan by night, black text on it; as text on slate it reads as it is (7.4:1).
  accent: 0x00b4f0,
  accentInk: 0x00b4f0,
  onAccent: 0x05080b,
  // Not pure black: the room divides by its luma (`paralivesMaterial.js`).
  shadow: 0x05080b,
  // Moonlight through the window, pale and cool rather than blue; the lamps do the
  // lighting. The sky and the ground keep the old fill's brightness, only cool-shifted.
  keyLight: 0xb9c9d8,
  skyLight: 0x283c4a,
  groundLight: 0x18232d,
  // The lamps: a cool white.
  lampLight: 0xf4f9ff,
};

/**
 * Every object's colour times this, by theme (linear RGB): neutral, a hair cool, by
 * day; darker and toward cyan at night. Faded with the theme (`paralivesMaterial.js`).
 * Not in the CSS.
 */
export const THEME_TINT = {
  light: [1.0, 1.0, 1.02],
  dark: [0.86, 0.93, 1.0],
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
