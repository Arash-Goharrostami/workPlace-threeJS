import * as THREE from 'three';
import { LIGHT } from './palette.js';
import { fade } from './fade.js';

/**
 * The hover highlight of the Paralives look (`docs/paralivesStyle.md`): the readable prop
 * under the pointer glows softly cyan, the brand accent, rather than being outlined. It is what the résumé's
 * `outlines` hook drives in this look (`resume/index.js`) — `picking.js` and
 * `wallFrameFocus.js` already call its `hover()` with the prop or print under the pointer,
 * or null.
 *
 * The glow is added to each Paralives material's emissive (`createParalivesMaterial()`),
 * faded in and out (`fade.js`); what a material glowed with before — a screen's light, a
 * lamp's strip at night — is remembered and put back. Materials that take no light (the
 * screens' pictures, unlit prints) are left as they are. `hold()` does nothing: a prop
 * being read is not lit.
 */

/** The glow's colour, its strength at full, and how long it takes to come and go (ms). */
// Cyan is far more saturated than the butter it replaced, so it glows at less strength.
export const GLOW = { color: new THREE.Color(LIGHT.accent), strength: 0.1, ms: 180 };

/** The Paralives materials under `object`, each once. */
function materialsUnder(object) {
  const found = new Set();
  object?.traverse((node) => {
    if (!node.isMesh) return;
    for (const material of [].concat(node.material)) {
      if (material?.userData?.paralives && material.emissive) found.add(material);
    }
  });
  return [...found];
}

export function createHoverGlow() {
  /** Per material lit now: its own emissive, how lit it is (0–1), and its fade. */
  const lit = new Map();

  const add = new THREE.Color();
  const set = (material, entry, amount) => {
    entry.amount = amount;
    material.emissive.copy(entry.own).add(add.copy(GLOW.color).multiplyScalar(GLOW.strength * amount));
  };

  const fadeTo = (material, target) => {
    let entry = lit.get(material);
    if (!entry) {
      if (target === 0) return;
      // Not a click's pulse (`propClick.js`) caught mid-flare: that is not its own.
      entry = { own: (material.userData.glowBase ?? material.emissive).clone(), amount: 0, stop: null };
      lit.set(material, entry);
    }
    entry.stop?.();
    const from = entry.amount;
    entry.stop = fade(GLOW.ms, (t) => {
      set(material, entry, from + (target - from) * t);
      if (t === 1 && target === 0) {
        material.emissive.copy(entry.own);
        lit.delete(material);
      }
    });
  };

  let current = new Set();
  return {
    hover(object) {
      const next = new Set(materialsUnder(object));
      for (const material of current) if (!next.has(material)) fadeTo(material, 0);
      for (const material of next) if (!current.has(material)) fadeTo(material, 1);
      current = next;
    },
    hold() {},
  };
}
