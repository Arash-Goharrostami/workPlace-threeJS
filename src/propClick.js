import * as THREE from 'three';
import { fade } from './fade.js';
import { uiPop } from './uiSound.js';
import { GLOW } from './hoverGlow.js';
import { onRayClick } from './canvasClick.js';
import { contains, nearestHit } from './resume/picking.js';

/**
 * Click one of `props` and it answers with its `react(object)`: for
 * the props that had nothing to do on a click (the lamps, the bench instruments, the
 * figurines…). `hop()`, `spin()`, `swing()` and `pulse()` are the answers on offer. Each
 * pops (`uiPop()`), puts the prop back exactly as it found it, so no shadow or cable is
 * left out of place, and ignores a click while it is still going. Each returns whether
 * it started, so a lamp toggles the theme once per hop rather than once per click.
 *
 * Like the other props with a click of their own, it listens on the canvas itself; it
 * casts against the whole room (`nearestHit()`) and answers only when the nearest thing
 * under the pointer is one of its props, so the desk in front of the Mac Pro keeps its
 * click. `picking.js` is handed the same objects, to swallow their clicks.
 */

/** Honoured as the idle pan does it (`resume/idleOrbit.js`): no movement, only the pulse. */
const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)');

/** The hop: how long (ms), how high in world centimetres, and how much it stretches and squashes. */
const HOP = { ms: 350, lift: 0.4, squash: 0.04 };
/** The chair's turn, in ms. */
const SPIN_MS = 1200;
/** The telescope's swing: how long (ms) and its first, widest angle. */
const SWING = { ms: 900, angle: THREE.MathUtils.degToRad(4) };
/** The pulse: how long (ms) and how strong at its peak, in hover glows (`hoverGlow.js`). */
const PULSE = { ms: 350, gain: 1.5 };

const UP = new THREE.Vector3(0, 1, 0);
const scratch = new THREE.Vector3();

/** Props mid-answer, and those of them that move. */
const busy = new Set();
const moving = new Set();
/** Whether any prop is moving: `main.js` keeps the full frame rate and the shadows with it. */
export const propsMoving = () => moving.size > 0;

/** Runs `step(t)` on `object` over `ms` with a pop, unless it is already answering. */
function play(object, ms, step, moves = true) {
  if (busy.has(object)) return false;
  busy.add(object);
  if (moves) moving.add(object);
  uiPop();
  fade(ms, (t) => {
    step(t);
    if (t === 1) {
      busy.delete(object);
      moving.delete(object);
    }
  });
  return true;
}

/** A few millimetres up and back down, stretched on the way up and squashed on the way down. */
export function hop(object) {
  if (REDUCED_MOTION.matches) return pulse(object);
  const position = object.position.clone();
  const scale = object.scale.clone();
  // World centimetres taken through the parent's scale, as `pencilNudge.js` does.
  const lift = HOP.lift / (object.parent?.getWorldScale(scratch).y || 1);
  return play(object, HOP.ms, (t) => {
    const s = Math.sin(2 * Math.PI * t) * HOP.squash;
    object.position.copy(position);
    object.position.y += Math.sin(Math.PI * t) * lift;
    object.scale.copy(scale).multiply(scratch.set(1 - s / 2, 1 + s, 1 - s / 2));
    if (t === 1) object.scale.copy(scale);
  });
}

/** One full turn about its vertical middle, easing out — the office chair. */
export function spin(object) {
  if (REDUCED_MOTION.matches) return pulse(object);
  // About its own middle, not its origin, which may stand off the seat.
  const middle = object.parent.worldToLocal(new THREE.Box3().setFromObject(object).getCenter(new THREE.Vector3()));
  return turn(object, SPIN_MS, (t) => 2 * Math.PI * (1 - (1 - t) ** 2), middle);
}

/** A swing either way about its origin that dies away — the telescope, on its mount. */
export function swing(object) {
  if (REDUCED_MOTION.matches) return pulse(object);
  return turn(object, SWING.ms, (t) => SWING.angle * Math.sin(3 * Math.PI * t) * (1 - t), object.position.clone());
}

/** Yaws `object` by `angleAt(t)` about the vertical through `about` (parent space). */
function turn(object, ms, angleAt, about) {
  const position = object.position.clone();
  const yaw = object.rotation.y;
  const arm = position.clone().sub(about);
  return play(object, ms, (t) => {
    const angle = angleAt(t);
    object.position.copy(about).add(scratch.copy(arm).applyAxisAngle(UP, angle));
    object.rotation.y = yaw + angle;
    if (t === 1) {
      object.position.copy(position);
      object.rotation.y = yaw;
    }
  });
}

/**
 * A brief flare of its glow, nothing moved — for the props held by a cable (the Mac Pro,
 * the printer, the ScreenBar, the soldering kit), which a hop would leave behind. It adds
 * the hover glow's cyan to the Paralives materials' emissive, which is black at rest, so a
 * tap shows it as well as a hover. A hover fading in or out rewrites the emissive as it
 * goes, so each step lays the flare over whatever is there then, and the last puts that
 * back exactly; `glowBase` keeps a hover that starts meanwhile from taking the flare as
 * the material's own (`hoverGlow.js`).
 */
export function pulse(object) {
  const materials = new Map();
  object.traverse((node) => {
    if (!node.isMesh) return;
    for (const material of [].concat(node.material)) {
      if (material?.userData?.paralives && material.emissive) materials.set(material, { base: new THREE.Color(), written: null });
    }
  });
  const add = new THREE.Color();
  return play(object, PULSE.ms, (t) => {
    add.copy(GLOW.color).multiplyScalar(t === 1 ? 0 : GLOW.strength * PULSE.gain * Math.sin(Math.PI * t));
    for (const [material, entry] of materials) {
      if (!entry.written?.equals(material.emissive)) entry.base.copy(material.emissive);
      entry.written = material.emissive.copy(entry.base).add(add).clone();
      if (t === 1) delete material.userData.glowBase;
      else material.userData.glowBase = entry.base;
    }
  }, false);
}

/**
 * Wires `props` — `{ name, react }` — and returns `objects()`, the ones in the room now,
 * for `picking.js`. Found by name, and again whenever one is not in the room: the chair,
 * the spools and the telescope arrive after it (`placeLater` in `loadModel.js`), and the
 * chair takes the place of a stand-in of the same name.
 */
export function setupPropClick({ camera, canvas, model, props, enabled = () => true }) {
  const targets = props.map((prop) => ({ ...prop, object: null }));
  const resolve = () => {
    for (const prop of targets) {
      if (!prop.object || !contains(model, prop.object)) prop.object = model.getObjectByName(prop.name) ?? null;
    }
    return targets.filter((prop) => prop.object);
  };
  const objects = () => resolve().map((prop) => prop.object);

  onRayClick(canvas, camera, (raycaster) => {
    const live = resolve();
    const node = nearestHit(raycaster, model)?.object;
    const prop = node && live.find((target) => contains(target.object, node));
    prop?.react(prop.object);
  }, enabled);

  return { objects };
}
