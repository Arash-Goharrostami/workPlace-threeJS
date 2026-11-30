import { BASE } from './palette.js';

/**
 * The Paralives theme's surfaces: how each kind of material is shaded, by name, so an
 * object picks `'wood'` or `'metal'` rather than tuning numbers of its own (see
 * `docs/paralivesStyle.md`, "Materials"). Every colour is a `BASE` token.
 *
 * The parameters, for the shader that reads them:
 *
 * - `color`: the base colour, or `null` where the object passes its own (`recipe()`).
 * - `wrap` (0–1): how far the light wraps round the shadow side, so no side goes black.
 * - `shadeShift` (0–1): how far the shadow side moves toward the theme's `shadow` tint
 *   (`paletteFor()`): warm in the light, cool in the shade.
 * - `sheen` and `sheenWidth` (0–1): a broad, soft highlight and how wide it is; wide
 *   reads as satin, narrow as gloss.
 * - `rim` (0–1): the soft light round a silhouette that parts an object from what is
 *   behind it, in place of an outline.
 * - `grain`: `null`, or `{ kind, scale, contrast }` for low-frequency painted detail,
 *   `kind` one of `'wood'`, `'boards'`, `'weave'`, `'felt'`.
 * - `opacity`: below 1 for glass only.
 * - `glow` (0–1): self-lit, ignoring the room's light; for screens and lamp shades.
 *
 * Material names are not touched by any of this: a recipe chooses how a material is
 * shaded, never what it is called.
 */

const DEFAULTS = {
  color: null,
  wrap: 0.5,
  shadeShift: 0.35,
  sheen: 0,
  sheenWidth: 0.5,
  rim: 0,
  grain: null,
  opacity: 1,
  glow: 0,
};

const define = (params) => Object.freeze({ ...DEFAULTS, ...params });

/** A first pass at every surface, to be tuned in the lab. */
export const RECIPES = Object.freeze({
  // The desk top, the guitar, the shelves.
  wood: define({ color: BASE.walnut, sheen: 0.25, sheenWidth: 0.7, rim: 0.25, grain: { kind: 'wood', scale: 1, contrast: 0.12 } }),
  // The floor's honey boards.
  floorWood: define({ color: BASE.honey, shadeShift: 0.3, sheen: 0.2, sheenWidth: 0.8, grain: { kind: 'boards', scale: 1, contrast: 0.15 } }),
  // Walls and ceiling: plain matte blue-grey.
  wall: define({ color: BASE.wall, wrap: 0.6, shadeShift: 0.4 }),
  // The skirting and the window frame: cream paint with a faint sheen.
  paintedTrim: define({ color: BASE.cream, sheen: 0.15, sheenWidth: 0.8, rim: 0.15 }),
  // The chair, the blind, the rug.
  fabric: define({ color: BASE.blue, wrap: 0.7, shadeShift: 0.4, sheen: 0.05, sheenWidth: 1, rim: 0.35, grain: { kind: 'weave', scale: 1, contrast: 0.08 } }),
  // The desk mats.
  felt: define({ color: BASE.felt, wrap: 0.7, shadeShift: 0.4, rim: 0.3, grain: { kind: 'felt', scale: 1, contrast: 0.06 } }),
  // The printer, the mouse, the cube, the figurines: each in its own colour.
  plastic: define({ sheen: 0.35, sheenWidth: 0.5, rim: 0.3 }),
  // Cables, feet and grips.
  rubber: define({ color: BASE.cocoa, wrap: 0.6, shadeShift: 0.3, sheen: 0.1, sheenWidth: 0.9, rim: 0.25 }),
  // Apple's aluminium: the displays, the Mac Pro, the MacBook.
  metal: define({ color: BASE.silver, wrap: 0.35, shadeShift: 0.3, sheen: 0.55, sheenWidth: 0.55, rim: 0.4 }),
  // Space grey, and the desk's frame.
  darkMetal: define({ color: BASE.spaceGrey, wrap: 0.35, shadeShift: 0.3, sheen: 0.45, sheenWidth: 0.55, rim: 0.4 }),
  // The mug, the chess pieces: each in its own colour.
  ceramic: define({ shadeShift: 0.3, sheen: 0.4, sheenWidth: 0.45, rim: 0.3 }),
  // The books' pages, the magazine, the notes.
  paper: define({ color: BASE.cream, wrap: 0.7, rim: 0.1 }),
  // Window and lamp glass: tinted, mostly opaque, one soft highlight.
  glass: define({ color: BASE.dustyBlue, wrap: 0.4, shadeShift: 0.2, sheen: 0.6, sheenWidth: 0.3, rim: 0.3, opacity: 0.35 }),
  // Every lit screen keeps its own image (`color` stays null) and lights itself.
  screen: define({ glow: 1 }),
  // A lamp's shade while it is on.
  lampShade: define({ color: BASE.butter, glow: 0.8 }),
});

/**
 * The recipe `name`, with `overrides` laid over it: `recipe('plastic', { color:
 * BASE.terracotta })`. Throws on an unknown name, so a typo is caught at load time.
 */
export function recipe(name, overrides = {}) {
  const base = RECIPES[name];
  if (!base) throw new Error(`No material recipe "${name}"`);
  return { ...base, ...overrides };
}
