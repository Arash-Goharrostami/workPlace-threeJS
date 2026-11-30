import * as THREE from 'three';
import { QUALITY, TIER } from './quality.js';
import { currentTheme, onThemeChange } from './theme.js';
import { NIGHT } from './sketchOutline.js';
import { currentLook } from './look.js';
import { DARK } from './palette.js';
import { fade, FADE_MS } from './fade.js';

/**
 * The room's light at night: the BenQ ScreenBar over the main display (`screenbar.js`).
 * In the dark theme the room has no light of its own (`environment.js` turns the key
 * light off), and the bar is drawn as what it is, a line of light along its reflector.
 *
 * The paint takes no light (`sketch.js`), so a light shows only as what is drawn for it:
 *
 * - **Shadows**: `LIGHTS` spot lights spaced along the reflector, aimed down and forward
 *   onto the desk. Each casts part of a shadow (`SHADOW_SHARE`), so where all of them
 *   are blocked it is dark and where only some are it is lighter: the soft edge of a
 *   line light.
 *   The desk's paint cannot take a shadow either, so a shadow-only plane is laid over
 *   the top a hair above the mats, in the walls' navy (as `addRoomShadows()` does).
 * - **The pool**: a warm, soft-edged ellipse on the keyboard mat and on the mouse pad
 *   (`aimLamp()`, once they are placed), where the beam is aimed.
 * - **The glow**: the reflector painted a step brighter, and a soft strip of light
 *   just under the bar.
 *
 * - **The night**: the rest of the room darkened, lit only near the lamp — the night
 *   pass in `sketchOutline.js`, handed the reflector's line and the beam's aim here.
 *
 * All of it is shown in the dark theme only. The lights, the pool and the glow hang
 * off the bar, so they move with the display; the shadow plane covers the whole desk.
 *
 * In the Paralives look (`look.js`) the room's own material takes light and shadow, so
 * of the above only the real parts are kept: the spot lights — the evening's light, in
 * the palette's lamp colour and stronger (`EVENING`) — the glow strip, and the reflector,
 * which glows. The painted pool and the shadow-only copies would draw the light and the
 * shadows a second time, and are left out. The lamp fades in and out with the theme
 * (`fade.js`) as the room's own light does.
 */

/** The Paralives look's lamp: drawn by the material, not painted. */
const PARALIVES = currentLook() !== 'sketch';

/**
 * The Paralives look's lamp: its one light's colour and strength on the desk where it is
 * aimed, its half-angle and the softness of its edge, how far it reaches (cm; it fades
 * smoothly to nothing there), how fast it weakens with distance, and the reflector's
 * glow. Full on the desk, and spilling past the desk's front onto the floor, weaker the
 * further it goes. Seen from the bar, the desk top hides the floor out to about a metre
 * past its front edge, so that is the desk's shadow, and the floor beyond — the chair,
 * the rug — is ~2.3 m off: the reach, decay and cone are set so it gets about a
 * fifth of the desk's light there, fading out past the chair. A tenth was enough on
 * the terracotta rug; on the dark grey one (`rug`) it no longer showed.
 */
const EVENING = { color: DARK.lampLight, intensity: 1.7, cone: 0.85, penumbra: 0.6, reach: 360, decay: 0.75, reflector: DARK.lampLight };

/**
 * The strength that gives `EVENING.intensity` at the light's aim: with `decay` a light
 * weakens with distance, so it is scaled by how far its target is.
 */
function eveningStrength(light) {
  const from = light.getWorldPosition(new THREE.Vector3());
  const to = light.target.getWorldPosition(new THREE.Vector3());
  return EVENING.intensity * from.distanceTo(to) ** EVENING.decay;
}

/** How many lights stand for the line, spaced evenly along the reflector. */
const LIGHTS = 3;

/**
 * How much of a shadow each light casts. three.js multiplies the lights' shadows, so
 * with three at this share a point all three are blocked from is ~90% dark, and one
 * blocked from only one or two is about half that: the soft edge of a line light.
 */
const SHADOW_SHARE = 0.55;

/**
 * A weak device draws one light, in the middle of the bar, casting the whole shadow: one
 * shadow map instead of three, for a harder shadow edge and the same night. So does the
 * Paralives look on every device: its lights stay in the scene by day too (see
 * `fadeTheme()`), so each one is paid for at every pixel all the time.
 */
const COUNT = TIER === 'low' || PARALIVES ? 1 : LIGHTS;
const SHARE = COUNT === 1 ? 1 : SHADOW_SHARE;

/** The beam's half-angle and the softness of its edge (0–1). */
const CONE = 1.0;
const PENUMBRA = 0.8;

/** How far in front of the bar the beams are aimed, on the desk, in cm. */
const REACH = 22;

/** How far below the reflector the lights sit, so the bar does not shadow them, in cm. */
const DROP = 0.6;

/** The light's colour: a warm white. */
const WARM = 0xfff1dc;

/** How dark a shadow falls on the desk, in the walls' navy (`roomSketch.js`). */
const SHADOW_COLOR = 0x0b0e18;
const SHADOW_OPACITY = 0.75;

/** How far above the desk top the shadow plane and the pool lie, clearing the mats, in cm. */
const LIFT = 0.8;

/** The pool's strength at its centre, its size against the reflector, and how far forward it runs, in cm. */
const POOL_ALPHA = 0.2;
const POOL_WIDTH = 1.3;
const POOL_DEPTH = 50;

/** The reflector's paint at night, a step brighter than by day (`STYLE.screenbar`). */
const LIT_REFLECTOR = 0xfffaf0;

/** The glow strip under the bar's front edge: its height, in cm, and strength. */
const GLOW_DEPTH = 4;
const GLOW_ALPHA = 0.55;

/** What `aimLamp()` re-aims, kept by `addLampLight()`. */
const lamp_ = { holder: null, lights: [], pool: null, environment: null, local: null, catchers: [], scene: null };

/** How far above a mat the pool on it lies, in cm. */
const POOL_LIFT = 0.3;

/** The mats the lamp is aimed at: the keyboard's on the tray, and the mouse pad. */
const AIM_AT = ['Desk_mat', 'Mouse_mat'];

/**
 * Aims the lamp at the keyboard mat and the mouse pad, once they are placed: the
 * lights (and so their shadows) and the night's beam at the middle of the two, and
 * a pool laid on each. Until then, or with neither found, the first aim stands.
 */
export function aimLamp(model) {
  const { holder, lights, environment, local } = lamp_;
  if (!holder) return;
  const mats = AIM_AT.map((name) => model.getObjectByName(name)).filter(Boolean);
  if (!mats.length) return;

  const both = new THREE.Box3();
  for (const mat of mats) both.union(new THREE.Box3().setFromObject(mat));
  const centre = both.getCenter(new THREE.Vector3());
  for (const light of lights) {
    light.target.position.copy(local(light.getWorldPosition(new THREE.Vector3()).x, centre.y, centre.z));
    if (!PARALIVES) continue;
    // A new aim is a new distance: keep the desk as bright, and the fade where it stands.
    holder.updateMatrixWorld(true);
    const strength = eveningStrength(light);
    light.intensity *= strength / light.userData.strength;
    light.userData.strength = strength;
  }
  NIGHT.aim.copy(local(centre.x, centre.y, centre.z));

  // A pool on each mat, at its own height, in place of the first one.
  if (lamp_.pool) {
    lamp_.pool.removeFromParent();
    lamp_.pool.geometry.dispose();
    lamp_.pool.material.map?.dispose();
    lamp_.pool.material.dispose();
    lamp_.pool = null;
  }
  for (const mat of mats) {
    // The Paralives look's lights draw their own pools, and its mats take the shadows.
    if (PARALIVES) continue;
    const box = new THREE.Box3().setFromObject(mat);
    const size = box.getSize(new THREE.Vector3());
    const at = box.getCenter(new THREE.Vector3());
    const pool = flatPlane(size.x * 1.3, size.z * 1.4, poolCanvas(128), THREE.NormalBlending);
    pool.name = `Lamp_pool_${mat.name}`;
    pool.position.copy(local(at.x, box.max.y + POOL_LIFT, at.z));
    holder.add(pool);

    // The keyboard and the mouse shadow their mats, and the desk top's edge the tray's.
    shadeAtNight(mat);
  }
  holder.updateMatrixWorld(true);
  environment.refreshShadows();
}

/**
 * Hangs the lamp's light off `bar`, over the desk whose world box is `deskBox`, and
 * shows it whenever the theme is dark.
 */
export function addLampLight(model, bar, deskBox, environment) {
  const scene = model.parent ?? model;
  bar.updateMatrixWorld(true);

  let reflector = null;
  bar.traverse((node) => {
    if (node.isMesh && !reflector && node.material?.name === 'Reflector') reflector = node;
  });
  const lamp = new THREE.Box3().setFromObject(reflector ?? bar);
  const top = deskBox?.max.y ?? lamp.min.y - 40;
  const floorY = top + LIFT;
  const width = lamp.max.x - lamp.min.x;
  const front = lamp.max.z;
  const centreX = (lamp.min.x + lamp.max.x) / 2;

  // Hung off the bar with its stretch undone, so what hangs here is measured in world
  // centimetres and still follows the bar when the display is moved.
  const holder = new THREE.Group();
  holder.name = 'Lamp_light';
  bar.add(holder);
  holder.scale.set(1 / bar.scale.x, 1 / bar.scale.y, 1 / bar.scale.z);
  holder.updateMatrixWorld(true);
  const local = (x, y, z) => holder.worldToLocal(new THREE.Vector3(x, y, z));

  // The lights, each casting part of a shadow (see `SHADOW_SHARE`).
  const lights = [];
  const mapSize = Math.max(512, QUALITY.shadowMap / 2);
  for (let i = 0; i < COUNT; i++) {
    const x = lamp.min.x + width * (i + 0.5) / COUNT;
    const light = PARALIVES
      ? new THREE.SpotLight(EVENING.color, 0, EVENING.reach, EVENING.cone, EVENING.penumbra, EVENING.decay)
      : new THREE.SpotLight(WARM, 0.5, 0, CONE, PENUMBRA, 0);
    light.name = `Lamp_light_${i + 1}`;
    light.position.copy(local(x, lamp.min.y - DROP, (lamp.min.z + front) / 2));
    light.castShadow = true;
    light.shadow.intensity = SHARE;
    light.shadow.mapSize.set(mapSize, mapSize);
    light.shadow.bias = -0.0005;
    light.shadow.normalBias = 0.02;
    light.shadow.camera.near = 1;
    light.shadow.camera.far = PARALIVES ? EVENING.reach : 250;
    light.target.position.copy(local(x, top, front + REACH));
    holder.add(light, light.target);
    holder.updateMatrixWorld(true);
    light.userData.strength = eveningStrength(light);
    lights.push(light);
  }

  // The pool, laid flat on the desk in front of the display.
  const poolW = width * POOL_WIDTH;
  const pool = flatPlane(poolW, POOL_DEPTH, poolCanvas(96), THREE.NormalBlending);
  pool.name = 'Lamp_pool';
  pool.position.copy(local(centreX, floorY, front + POOL_DEPTH / 2));
  // The Paralives look's lights draw their own pool.
  if (!PARALIVES) holder.add(pool);

  // The glow strip, hanging just under the bar's front edge and facing the room — the
  // underside itself is hidden from anywhere a visitor looks.
  const glow = flatPlane(width, GLOW_DEPTH, glowCanvas(), THREE.AdditiveBlending);
  glow.name = 'Lamp_glow';
  glow.rotation.x = 0;
  glow.position.copy(local(centreX, lamp.min.y - GLOW_DEPTH * 0.3, front + 0.2));
  holder.add(glow);

  // The night's shadow-only copies, shown and hidden with the theme; the desk's and
  // the mats' are laid by `shadeAtNight()` once they are placed.
  const catchers = [];

  // The lamp's line for the night pass: the reflector's length just under it, and the
  // point on the desk its beam is aimed at.
  NIGHT.holder = holder;
  NIGHT.a.copy(local(lamp.min.x, lamp.min.y - DROP, (lamp.min.z + front) / 2));
  NIGHT.b.copy(local(lamp.max.x, lamp.min.y - DROP, (lamp.min.z + front) / 2));
  NIGHT.aim.copy(local(centreX, top, front + REACH));
  NIGHT.front.copy(local(centreX, lamp.min.y, front));
  Object.assign(lamp_, { holder, lights, pool, environment, local, catchers, scene });

  const dayReflector = reflector?.material.color.clone();

  function useTheme(theme) {
    const night = theme === 'dark';
    holder.visible = night;
    NIGHT.on = night;
    for (const catcher of catchers) catcher.visible = night;
    if (reflector) reflector.material.color.set(night ? LIT_REFLECTOR : dayReflector);
    environment.refreshShadows();
  }

  // The Paralives look: the lights, the glow strip and the reflector's glow faded in and
  // out (the first time snapped). The holder stays shown by day with its light at 0:
  // hiding it changes the scene's count of lights, and three then recompiles every
  // material's shader — the long stall the theme switch used to have.
  const glowMaterial = glow.material;
  const glowOpacity = glowMaterial.opacity;
  const reflectorGlow = new THREE.Color(EVENING.reflector);
  let lit = 0;
  let stopFade = null;
  let first = true;
  function fadeTheme(theme) {
    const night = theme === 'dark';
    NIGHT.on = night;
    const set = (amount) => {
      lit = amount;
      for (const light of lights) light.intensity = light.userData.strength * amount;
      glowMaterial.opacity = glowOpacity * amount;
      reflector?.material.emissive?.copy(reflectorGlow).multiplyScalar(amount);
    };
    stopFade?.();
    if (first) {
      first = false;
      holder.visible = true;
      set(night ? 1 : 0);
      environment.refreshShadows();
      return;
    }
    const from = lit;
    stopFade = fade(FADE_MS, (t) => set(from + ((night ? 1 : 0) - from) * t));
  }

  const apply = PARALIVES ? fadeTheme : useTheme;
  apply(currentTheme());
  onThemeChange(apply);

  return holder;
}

/**
 * Lays a shadow-only copy over every mesh of `object`, shown at night only, so the
 * lamp's shadows fall on something whose own material cannot show them: the desk and
 * the mats, painted flat, and the rug, lit by the room's fill rather than by the lamp.
 * Each copy is the mesh's own shape, so a shadow lands only where there is something
 * to land on — a plane over the desk's box hung its shadows in the air past the edge.
 */
export function shadeAtNight(object) {
  // The Paralives look's surfaces take the lamp's shadows themselves.
  if (PARALIVES) return;
  const meshes = [];
  object.traverse((node) => {
    if (node.isMesh && !node.userData.overlay) meshes.push(node);
  });
  for (const mesh of meshes) {
    const shade = new THREE.Mesh(mesh.geometry, shadowOnlyMaterial());
    shade.name = `${mesh.name}_night_shadow`;
    shade.receiveShadow = true;
    shade.castShadow = false;
    shade.userData.overlay = true;
    shade.raycast = () => {};
    shade.renderOrder = 1;
    shade.visible = NIGHT.on;
    mesh.add(shade);
    lamp_.catchers.push(shade);
  }
  lamp_.environment?.refreshShadows();
}

/**
 * The night's shadow-only material, in the walls' navy: set a touch toward the camera
 * so it wins over the surface it copies, and drawn after the pools (`renderOrder` on
 * the mesh) so a shadow falls over them too.
 */
function shadowOnlyMaterial() {
  const material = new THREE.ShadowMaterial({
    color: SHADOW_COLOR,
    opacity: SHADOW_OPACITY,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  material.userData.keepColor = true;
  return material;
}

/** A flat, unlit, see-through plane lying face up, drawing `canvas`; never picked or inked. */
function flatPlane(width, depth, canvas, blending) {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    blending,
    toneMapped: false,
  });
  material.userData.keepColor = true;
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
  plane.rotation.x = -Math.PI / 2;
  plane.castShadow = false;
  plane.receiveShadow = false;
  plane.userData.overlay = true;
  plane.raycast = () => {};
  return plane;
}

/** The pool: a warm ellipse, strongest at `centreY` (of 256, top = toward the bar) and fading to nothing. */
function poolCanvas(centreY) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  // Squashed into the plane's own proportions by its UVs, so a circle here is an ellipse there.
  const gradient = ctx.createRadialGradient(128, centreY, 0, 128, 128, 128);
  const warm = (alpha) => `rgba(255, 236, 205, ${alpha})`;
  gradient.addColorStop(0, warm(POOL_ALPHA));
  gradient.addColorStop(0.55, warm(POOL_ALPHA * 0.55));
  gradient.addColorStop(1, warm(0));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  return canvas;
}

/** The glow strip: bright along its middle, fading at its edges and ends. */
function glowCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  const across = ctx.createLinearGradient(0, 0, 0, 32);
  const warm = (alpha) => `rgba(255, 241, 220, ${alpha})`;
  across.addColorStop(0, warm(0));
  across.addColorStop(0.5, warm(GLOW_ALPHA));
  across.addColorStop(1, warm(0));
  ctx.fillStyle = across;
  ctx.fillRect(0, 0, 256, 32);
  // Fade the two ends.
  ctx.globalCompositeOperation = 'destination-in';
  const along = ctx.createLinearGradient(0, 0, 256, 0);
  along.addColorStop(0, 'rgba(0, 0, 0, 0)');
  along.addColorStop(0.08, 'rgba(0, 0, 0, 1)');
  along.addColorStop(0.92, 'rgba(0, 0, 0, 1)');
  along.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = along;
  ctx.fillRect(0, 0, 256, 32);
  return canvas;
}
