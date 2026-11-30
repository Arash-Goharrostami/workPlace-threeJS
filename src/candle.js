import * as THREE from 'three';
import { loadGLB } from './gltfLoader.js';
import { sketchObject, STYLE } from './sketch.js';
import { currentTheme, onThemeChange } from './theme.js';
import { currentLook } from './look.js';
import { fade, FADE_MS } from './fade.js';
import { QUALITY } from './quality.js';

/**
 * A chamberstick beside the chess board: a brass dish with a ring handle and one candle,
 * lit at night so the board can be seen, out by day.
 *
 * The source (`tmp/candelabra.usdz`, `npm run convert candelabra`) is three pieces side
 * by side — a tall candlestick, a three-arm candelabra and this one, the smallest, in the
 * middle. `npm run shrink -- candle --only POSVMAL_LOW,KANDY_LOW_4 --drop-empty
 * --no-textures` keeps only its holder (`POSVMAL_LOW`) and candle (`KANDY_LOW_4`) and
 * drops the maps, since the look replaces every material: 8.41 MB → 19 KB.
 *
 * The source's flames are one mesh for all five candles, so the flame is drawn here
 * instead (`buildFlame()`), which also lets it flicker and fade with the theme.
 */
export const MODEL_URL = 'models/candle.glb';

/** Holder and candle together, base to wick, in cm. */
const HEIGHT = 15;

/** The two parts share the source's one material; each gets a copy under its own name. */
const PARTS = { POSVMAL_LOW: 'Holder', KANDY_LOW_4: 'Wax' };

/**
 * Where its origin sits, in world centimetres and degrees (`YXZ`, as edit mode's readout
 * prints it): on the desk to the right of the chess board, clear of the books behind.
 */
const TRANSFORM = {
  position: [120, 85.4, 42.8],
  rotation: [0, -30, 0],
};

/**
 * The flame, in cm: its height and width, the wick's length under it, and its colours —
 * a pale core in a warm body, and a soft halo around both. Warm against the room's white
 * and blue lights (`palette.js`): a cold candle would not read as one.
 */
const FLAME = {
  height: 2.2,
  width: 0.9,
  wick: 0.45,
  core: 0xfff6e4,
  body: 0xffc27a,
  halo: 0xffb566,
  haloSize: 7,
  haloOpacity: 0.35,
};

/**
 * The Paralives look's candle light: a point light at the flame. `intensity` is what it
 * gives at `aim` cm away, about the board's middle (scaled by `decay`, as
 * `eveningStrength()` in `lampLight.js` does); it fades smoothly to nothing at `reach`, so
 * it lights the board and the desk around it and not the room.
 *
 * It casts a shadow, so the desk top stops it: without one it lit the shelf and the
 * stool under the desk straight through the wood. A point shadow is six shadow renders,
 * so its map is a quarter of the tier's (`QUALITY.shadowMap`). It is drawn whenever the
 * room's shadows are (`refreshShadows()` in `environment.js`), day or night: holding it
 * back by day left it never drawn when the page opened by day, since a later switch to
 * night redraws no shadows.
 */
const LIGHT = { color: 0xffd9a8, intensity: 1.1, aim: 22, reach: 75, decay: 1 };

/** How much the flame flickers: its light, and its height, each a fraction either way. */
const FLICKER = { light: 0.1, height: 0.08 };

/** Loads the candle, scaled to `HEIGHT`, its base at its origin. The lab shows it as it is. */
export async function loadCandle(parent) {
  const gltf = await loadGLB(MODEL_URL);
  const candle = gltf.scene;
  candle.name = 'Candle';

  let wax = null;
  for (const [node, name] of Object.entries(PARTS)) {
    candle.getObjectByName(node)?.traverse((mesh) => {
      if (!mesh.isMesh) return;
      mesh.material = mesh.material.clone();
      mesh.material.name = name;
      if (name === 'Wax') wax = mesh;
    });
  }
  sketchObject(candle, STYLE.candle);
  candle.traverse((node) => {
    if (!node.isMesh) return;
    node.castShadow = true;
    node.receiveShadow = true;
  });

  // Parented before measuring: the exporter's rotations sit on nodes of their own, so a
  // box taken while the candle is still detached would be in the wrong frame.
  parent.add(candle);
  candle.position.set(0, 0, 0);
  candle.rotation.set(0, 0, 0);
  candle.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(candle);
  candle.scale.setScalar(HEIGHT / (box.max.y - box.min.y));
  candle.updateMatrixWorld(true);

  // The base on the origin, so the readout's y is the desk's top.
  box.setFromObject(candle);
  const base = new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2);
  const offset = candle.worldToLocal(base);
  for (const child of candle.children) child.position.sub(offset);
  candle.updateMatrixWorld(true);

  if (wax) lightCandle(candle, wax);
  return candle;
}

/** Loads the candle and stands it where it was left, beside the chess board. */
export async function addCandle(parent) {
  const candle = await loadCandle(parent);
  candle.rotation.set(...TRANSFORM.rotation.map(THREE.MathUtils.degToRad), 'YXZ');
  // The placement is world-space but `parent` carries an offset of its own, so it has to
  // be converted into its local space.
  candle.position.copy(parent.worldToLocal(new THREE.Vector3().fromArray(TRANSFORM.position)));
  candle.updateMatrixWorld(true);
  return candle;
}

/**
 * Stands a wick on the candle's top and a flame on the wick, burning at night and out by
 * day, faded with the theme (`fade.js`), the first time snapped. In the Paralives look the
 * flame also lights its surroundings (`LIGHT`); the sketch paint takes no light, so there
 * the flame only keeps its own glow through the night pass (`hidesInk`).
 */
function lightCandle(candle, wax) {
  const top = new THREE.Box3().setFromObject(wax);
  const anchor = new THREE.Group();
  anchor.name = 'Candle_flame';
  anchor.position.copy(candle.worldToLocal(new THREE.Vector3((top.min.x + top.max.x) / 2, top.max.y, (top.min.z + top.max.z) / 2)));
  // Undoes the model's scale, so everything under it is in plain cm.
  anchor.scale.setScalar(1 / candle.scale.x);
  candle.add(anchor);

  const wick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.06, FLAME.wick, 6),
    new THREE.MeshBasicMaterial({ color: 0x2a2724 }),
  );
  wick.position.y = FLAME.wick / 2;
  anchor.add(wick);

  const flame = buildFlame();
  flame.position.y = FLAME.wick * 0.6;
  anchor.add(flame);

  const light = currentLook() !== 'sketch'
    ? new THREE.PointLight(LIGHT.color, 0, LIGHT.reach, LIGHT.decay)
    : null;
  if (light) {
    light.name = 'Candle_light';
    light.castShadow = true;
    const mapSize = Math.max(256, QUALITY.shadowMap / 4);
    light.shadow.mapSize.set(mapSize, mapSize);
    light.shadow.bias = -0.0005;
    light.shadow.normalBias = 0.02;
    light.shadow.camera.near = 1;
    light.shadow.camera.far = LIGHT.reach;
    light.position.y = FLAME.wick + FLAME.height * 0.4;
    anchor.add(light);
  }
  const strength = LIGHT.intensity * LIGHT.aim ** LIGHT.decay;

  let lit = 0;
  // A slow, uneven sway: three sines at unrelated rates, about −1 to 1.
  const flicker = () => {
    const t = performance.now() / 1000;
    return (Math.sin(t * 7.3) + Math.sin(t * 11.9 + 1.7) * 0.6 + Math.sin(t * 3.1 + 4.2) * 0.4) / 2;
  };
  flame.userData.core.onBeforeRender = () => {
    const n = flicker();
    flame.scale.set(lit, lit * (1 + FLICKER.height * n), lit);
    if (light) light.intensity = strength * lit * (1 + FLICKER.light * n);
  };

  let stopFade = null;
  let first = true;
  const set = (amount) => {
    lit = amount;
    flame.visible = amount > 0.001;
    flame.scale.setScalar(amount);
    // Never hidden, only dimmed to 0: a change in the count of lights recompiles every
    // material's shader (see `fadeTheme()` in `lampLight.js`).
    if (light) light.intensity = strength * amount;
  };
  const useTheme = (theme) => {
    const night = theme === 'dark';
    stopFade?.();
    if (first) {
      first = false;
      set(night ? 1 : 0);
      return;
    }
    const start = lit;
    stopFade = fade(FADE_MS, (t) => set(start + ((night ? 1 : 0) - start) * t));
  };
  useTheme(currentTheme());
  onThemeChange(useTheme);
}

/**
 * The flame: a teardrop in the warm body colour round a smaller, paler core, unlit and
 * drawn over the room's tone mapping so it reads as a light, with a soft halo sprite
 * around both. Its base is at the group's origin.
 */
function buildFlame() {
  const group = new THREE.Group();
  const teardrop = (scale) => {
    const points = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      // Round at the bottom, drawn out to a point at the top.
      const r = Math.sin(Math.PI * t ** 0.7) * (1 - t) ** 0.5 * (FLAME.width / 2) * scale;
      points.push(new THREE.Vector2(r, t * FLAME.height * scale));
    }
    return new THREE.LatheGeometry(points, 16);
  };
  const glow = (color, opacity) => new THREE.MeshBasicMaterial({
    color, transparent: true, opacity, depthWrite: false, toneMapped: false,
  });

  const body = new THREE.Mesh(teardrop(1), glow(FLAME.body, 0.85));
  const core = new THREE.Mesh(teardrop(0.55), glow(FLAME.core, 1));
  core.position.y = FLAME.height * 0.05;
  core.renderOrder = 1;
  // The night pass leaves them their own light (`sketchOutline.js`).
  body.userData.hidesInk = core.userData.hidesInk = true;

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: haloTexture(),
    color: FLAME.halo,
    transparent: true,
    opacity: FLAME.haloOpacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  }));
  halo.scale.setScalar(FLAME.haloSize);
  halo.position.y = FLAME.height * 0.45;

  group.add(body, core, halo);
  group.userData.core = core;
  return group;
}

/** A white radial falloff for the halo, tinted by its material. */
function haloTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
