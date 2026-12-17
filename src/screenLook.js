import * as THREE from 'three';
import { DARK, LIGHT } from './palette.js';
import { tonePaint } from './style.js';

/**
 * The room's screens in the Paralives look (`docs/paralivesStyle.md`, "Screens"). Their
 * pictures are drawn in code from tables of colours — a window's `TONES`, the phone's
 * `PALETTES` — and `forLook()` hands each table back as it is in the sketch look, or
 * toned in the Paralives one, so a screen keeps its layout of tones and moves into the
 * room's palette with it.
 *
 * A screen's greys are toned at their own lightness, unlike a prop's (`tonePaint()`),
 * which sends every near-black to one slate: a dark window is several near-blacks — its
 * ground, its sidebar, its cards — and they have to stay apart. The darks go the
 * evening's cool navy, the lights the day's paper, a touch warm, as the room's evening
 * and day do. A real colour is toned as a prop's is. The accent is the one colour
 * replaced outright: blue (`ACCENT`), the UI's.
 *
 * The look is fixed when the page loads, which is when these tables are built.
 */

/** The hue a dark grey is toned toward (the evening's navy), and a light one (the day's paper). */
const SRGB = THREE.SRGBColorSpace;
const HUE = {
  dark: new THREE.Color(DARK.card).getHSL({}, SRGB).h,
  light: new THREE.Color(LIGHT.paper).getHSL({}, SRGB).h,
};
/**
 * Below this saturation a colour is a grey; below this lightness, a dark one; and the
 * darkest and lightest a screen's grey is let be — never quite black or white. All in
 * sRGB, as the eye reads them, not three's linear HSL.
 */
const NEUTRAL = 0.18;
const DARK_BELOW = 0.35;
const RANGE = { min: 0.07, max: 0.97 };

/** A screen colour, as a hex number, moved into the palette (see above). */
function toneScreen(hex) {
  const c = new THREE.Color(hex);
  const hsl = c.getHSL({}, SRGB);
  if (hsl.s >= NEUTRAL) return tonePaint(hex);
  const l = Math.min(RANGE.max, Math.max(RANGE.min, hsl.l));
  if (l < DARK_BELOW) return c.setHSL(HUE.dark, 0.2, l, SRGB).getHex();
  return c.setHSL(HUE.light, l > 0.85 ? 0.12 : 0.06, l, SRGB).getHex();
}

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const RGBA = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i;

/**
 * A CSS colour — `#rgb`, `#rrggbb`, `rgb()` or `rgba()` — toned, in the same form and
 * with the same alpha; anything else (a font, a gradient's name) as it is.
 */
export function toneCss(css) {
  const hex = css.match(HEX);
  if (hex) {
    const digits = hex[1].length === 3 ? [...hex[1]].map((d) => d + d).join('') : hex[1];
    return `#${toneScreen(parseInt(digits, 16)).toString(16).padStart(6, '0')}`;
  }
  const rgba = css.match(RGBA);
  if (rgba) {
    const [r, g, b] = rgba.slice(1, 4).map(Number);
    const toned = toneScreen((r << 16) | (g << 8) | b);
    const channels = `${(toned >> 16) & 255}, ${(toned >> 8) & 255}, ${toned & 255}`;
    return rgba[4] === undefined ? `rgb(${channels})` : `rgba(${channels}, ${rgba[4]})`;
  }
  return css;
}

function toneDeep(value) {
  if (typeof value === 'string') return toneCss(value);
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 0xffffff) return toneScreen(value);
  if (Array.isArray(value)) return value.map(toneDeep);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, v]) => [key, toneDeep(v)]));
  }
  return value;
}

function merge(base, over) {
  if (!over || typeof over !== 'object' || Array.isArray(over)) return over ?? base;
  const out = { ...base };
  for (const [key, value] of Object.entries(over)) out[key] = merge(base?.[key], value);
  return out;
}

/**
 * `table` as the look in force has it: itself in the sketch look; in the Paralives look
 * every colour in it toned (CSS strings and hex numbers, at any depth), then
 * `overrides` laid over that — the place an accent turns blue. Only colour-shaped values
 * are touched: a number that is a size, not a colour, has to stay out of the table or
 * be put back by `overrides`.
 */
export function forLook(table, overrides) {
  return merge(toneDeep(table), overrides);
}

const css = (hex, alpha) => (alpha === undefined
  ? `#${hex.toString(16).padStart(6, '0')}`
  : `rgba(${(hex >> 16) & 255}, ${(hex >> 8) & 255}, ${hex & 255}, ${alpha})`);

/**
 * The screens' accent in the Paralives look, per theme: the brand cyan — as text its
 * darker, readable shade on a light screen — as a colour, a wash and a hairline; `lit`,
 * a lit button, and `onLit`, the glyph on it (black, as on the page's cyan pills).
 */
export const ACCENT = {
  light: { accent: css(LIGHT.accentInk), accentTint: css(LIGHT.accent, 0.12), accentLine: css(LIGHT.accent, 0.35), lit: css(LIGHT.accent), onLit: css(LIGHT.onAccent) },
  dark: { accent: css(DARK.accentInk), accentTint: css(DARK.accent, 0.14), accentLine: css(DARK.accent, 0.35), lit: css(DARK.accent), onLit: css(DARK.onAccent) },
};
