import * as THREE from 'three';
import { materialsOf } from './materials.js';
import { createParalivesMaterial } from './paralivesMaterial.js';
import { recipe } from './materialRecipes.js';
import { BASE } from './palette.js';
import {
  GLASS_OPACITY, screenOf, dropSmallParts, flattenToQuad, toneByMap, texelMap, sketchColour,
} from './sketch.js';

/**
 * The space `tonePaint()` reads and writes HSL in: sRGB, as the eye reads a colour —
 * three's own HSL is in its linear working space, where a mid grey is dark and a dark
 * blue looks saturated.
 */
const SRGB = THREE.SRGBColorSpace;

/**
 * How `tonePaint()` moves a colour: the hue a grey is tinted toward (`cocoa`'s slate
 * navy), how much colour a grey is given, how much of its colour a real colour keeps,
 * and how far its lightness is lifted toward `liftTo`.
 */
const TONE = {
  hue: new THREE.Color(BASE.cocoa).getHSL({}, SRGB).h,
  grey: 0.08,
  keep: 0.85,
  lift: 0.06,
  liftTo: 0.8,
};
/**
 * Below this saturation a colour is a grey; below / above these lightnesses, black /
 * white. All as the eye reads them, in sRGB (`SRGB`).
 */
const NEUTRAL = { saturation: 0.18, black: 0.2, white: 0.9 };

/**
 * A sketch paint moved into the Paralives palette (`docs/paralivesStyle.md`): black
 * becomes `cocoa` (slate navy) and white `cream`; a grey keeps its lightness — silver
 * stays silver, space grey space grey — with a little of the navy's blue; a real colour
 * keeps its hue, a little softer and lighter. Takes a hex number or a `THREE.Color`,
 * returns a hex number.
 */
export function tonePaint(colour) {
  const c = new THREE.Color(colour);
  const { h, s, l } = c.getHSL({}, SRGB);
  if (s < NEUTRAL.saturation) {
    if (l < NEUTRAL.black) return BASE.cocoa;
    if (l > NEUTRAL.white) return BASE.cream;
    return c.setHSL(TONE.hue, TONE.grey, l, SRGB).getHex();
  }
  return c.setHSL(h, s * TONE.keep, l + (TONE.liftTo - l) * TONE.lift, SRGB).getHex();
}

/** `style`'s paints, toned: what toneByMap() and texelMap() read their tones from. */
function toneStyle(style) {
  return {
    ...style,
    fill: style.fill === undefined ? undefined : tonePaint(style.fill),
    fills: style.fills && Object.fromEntries(Object.entries(style.fills).map(([name, hex]) => [name, tonePaint(hex)])),
  };
}

/** A `byMap` entry with its paints toned. */
function toneByMapEntry(entry) {
  return entry && {
    ...entry,
    light: entry.light === undefined ? undefined : tonePaint(entry.light),
    palette: entry.palette?.map(([seen, paint]) => [seen, tonePaint(paint)]),
  };
}

/**
 * The Paralives look (`docs/paralivesTheme.md`) put on a model: the counterpart of
 * `sketchObject()`, which calls this in its place outside the sketch look (`look.js`).
 * It takes the same arguments, so every loader already calling `sketchObject()` gets the
 * new look with no change of its own.
 *
 * Each part is drawn with `createParalivesMaterial()`, lit by the room and shadowed,
 * with no ink. Which recipe (`materialRecipes.js`) comes from the object's `STYLE` entry:
 *
 *     paralives: { recipe: 'metal', parts: { Glass: recipe('glass') } }
 *
 * a part listed by material name in `parts` first, then by the paint the sketch look
 * gives it in `paints` (`{ 0xc9cbcf: recipe('metal') }`, for a model whose parts are told
 * apart by colour rather than name — the MacBook's forty), then the object's `recipe`,
 * then `'plastic'`. The object's `recipe` is a name or, for one tuned for this object, a
 * recipe itself (`recipe('darkMetal', { color: null })`). `castShadow: false` beside
 * them keeps the object's shadow off the room (the room's own shell); it still receives
 * the others'.
 *
 * The colour is the recipe's own, else the one the sketch look paints that part
 * (`sketchColour()`), so an object not yet moved over still keeps its colours.
 *
 * `tone: true` moves every sketch paint the object gets — its fills, its own colours,
 * the tones a `byMap` reads off its map — into the Paralives palette through
 * `tonePaint()`, so a prop keeps the layout of colours the sketch look gave it, never
 * black. (This was `warm: true`, toward cream and cocoa brown, before the palette was
 * cooled.)
 *
 * Of `sketchObject()`'s options, those about the model are honoured as it honours them
 * — `hide`, `minSize`, `flatten`, `byMap`, `keepScreen`, `keepMaps` — and those about
 * the ink are ignored. Material names are kept, and the paint is marked `keepColor`, so
 * `darkenScene()` leaves it alone.
 */
export function styleObject(root, style, { hide = [], minSize = 0, flatten = [], byMap = {}, keepScreen = true, keepMaps = [] } = {}) {
  root.updateMatrixWorld(true);
  const screen = keepScreen ? screenOf(root) : null;
  const meshes = [];
  root.traverse((node) => {
    if (!node.isMesh || node.userData.styled || node.userData.overlay || node === screen) return;
    meshes.push(node);
  });

  const look = style.paralives ?? {};
  // What the map-read tones are taken from: the sketch's paints, or toned.
  const tones = look.tone ? toneStyle(style) : style;
  const toneOf = (name) => (look.tone ? toneByMapEntry(byMap[name]) : byMap[name]);
  const recipeOf = (name, paint) => look.parts?.[name]
    ?? (typeof paint === 'number' ? look.paints?.[paint] : undefined)
    ?? (typeof look.recipe === 'object' ? look.recipe : recipe(look.recipe ?? 'plastic'));

  const made = new Map();
  const trimmed = new WeakSet();
  for (const mesh of meshes) {
    mesh.userData.styled = true;
    const sources = materialsOf(mesh);
    // Glass all but invisible (the display's cover glass is 3% opaque) is left out, as
    // the sketch look leaves it out: drawn, it would be a solid sheet over what it covers.
    const glass = sources.every((source) => source?.transparent && source.opacity < GLASS_OPACITY);
    if (glass || sources.some((source) => hide.includes(source?.name))) {
      mesh.visible = false;
      continue;
    }
    if (sources.some((source) => flatten.includes(source?.name))) flattenToQuad(mesh);
    else if (minSize > 0 && !trimmed.has(mesh.geometry)) {
      trimmed.add(mesh.geometry);
      dropSmallParts(mesh.geometry, minSize);
    }
    const toned = !Array.isArray(mesh.material) && byMap[sources[0]?.name] && (sources[0].map ?? sources[0].emissiveMap)?.image;
    const texel = toned && byMap[sources[0].name].texel;
    if (toned && !texel) toneByMap(mesh, sources[0], toneOf(sources[0].name), tones);

    const materials = sources.map((source) => {
      if (!made.has(source)) {
        const name = source?.name ?? '';
        const paint = sketchColour(source, style);
        const options = { name, side: source?.side, color: look.tone && paint !== undefined ? tonePaint(paint) : paint };
        if (keepMaps.includes(name) && source.map) {
          // The picture times the material's own colour, as the sketch look draws it.
          options.color = source.color?.getHex() ?? 0xffffff;
          options.map = source.map;
        } else if (texel) {
          options.color = 0xffffff;
          options.map = texelMap(source, toneOf(name), tones);
        } else if (toned) {
          options.color = 0xffffff;
          options.vertexColors = true;
        }
        const params = recipeOf(name, paint);
        // A recipe with a colour of its own wins over the sketch colour, but not over
        // a picture or tones read off the model's map.
        if (params.color !== null && !options.map && !options.vertexColors) options.color = params.color;
        const material = createParalivesMaterial(params, options);
        if (options.map) {
          material.transparent ||= source.transparent;
          material.alphaTest = source.alphaTest;
        }
        material.userData.keepColor = true;
        made.set(source, material);
      }
      return made.get(source);
    });
    mesh.material = Array.isArray(mesh.material) ? materials : materials[0];
    mesh.castShadow = look.castShadow !== false;
    mesh.receiveShadow = true;
  }
}
