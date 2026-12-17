import * as THREE from 'three';
import { QUALITY } from './quality.js';
import { currentTheme, onThemeChange } from './theme.js';
import { DARK } from './palette.js';
import { fade, FADE_MS } from './fade.js';

/**
 * The room's light at night: the BenQ ScreenBar over the main display (`screenbar.js`).
 * In the dark theme the room's sun is off (`environment.js`), and the bar lights the
 * desk: one spot light under its reflector, aimed down and forward onto the mats — the
 * evening's light, in the palette's lamp colour (`EVENING`) — a soft glow strip just
 * under the bar, and the reflector glowing. The room's material takes the light and the
 * shadows itself. The lamp fades in and out with the theme (`fade.js`) as the room's own
 * light does, and hangs off the bar, so it moves with the display.
 */

/**
 * The lamp's one light: its colour and strength on the desk where it is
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

/** How far in front of the bar the beam is first aimed, on the desk, in cm. */
const REACH = 22;

/** How far below the reflector the light sits, so the bar does not shadow it, in cm. */
const DROP = 0.6;

/** The glow strip under the bar's front edge: its height, in cm, and strength. */
const GLOW_DEPTH = 4;
const GLOW_ALPHA = 0.55;

/** What `aimLamp()` re-aims, kept by `addLampLight()`. */
const lamp_ = { holder: null, light: null, environment: null, local: null };

/** The mats the lamp is aimed at: the keyboard's on the tray, and the mouse pad. */
const AIM_AT = ['Desk_mat', 'Mouse_mat'];

/**
 * Aims the lamp at the middle of the keyboard mat and the mouse pad, once they are
 * placed. Until then, or with neither found, the first aim stands.
 */
export function aimLamp(model) {
  const { holder, light, environment, local } = lamp_;
  if (!holder) return;
  const mats = AIM_AT.map((name) => model.getObjectByName(name)).filter(Boolean);
  if (!mats.length) return;

  const both = new THREE.Box3();
  for (const mat of mats) both.union(new THREE.Box3().setFromObject(mat));
  const centre = both.getCenter(new THREE.Vector3());
  light.target.position.copy(local(light.getWorldPosition(new THREE.Vector3()).x, centre.y, centre.z));
  // A new aim is a new distance: keep the desk as bright, and the fade where it stands.
  holder.updateMatrixWorld(true);
  const strength = eveningStrength(light);
  light.intensity *= strength / light.userData.strength;
  light.userData.strength = strength;
  environment.refreshShadows();
}

/**
 * Hangs the lamp's light off `bar`, over the desk whose world box is `deskBox`, and
 * shows it whenever the theme is dark.
 */
export function addLampLight(model, bar, deskBox, environment) {
  bar.updateMatrixWorld(true);

  let reflector = null;
  bar.traverse((node) => {
    if (node.isMesh && !reflector && node.material?.name === 'Reflector') reflector = node;
  });
  const lamp = new THREE.Box3().setFromObject(reflector ?? bar);
  const top = deskBox?.max.y ?? lamp.min.y - 40;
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

  // One light in the middle of the bar. It stays in the scene by day too (see `go()`),
  // so it is paid for at every pixel all the time: one shadow map, not one per stretch
  // of the line.
  const mapSize = Math.max(512, QUALITY.shadowMap / 2);
  const light = new THREE.SpotLight(EVENING.color, 0, EVENING.reach, EVENING.cone, EVENING.penumbra, EVENING.decay);
  light.name = 'Lamp_light_1';
  light.position.copy(local(centreX, lamp.min.y - DROP, (lamp.min.z + front) / 2));
  light.castShadow = true;
  light.shadow.mapSize.set(mapSize, mapSize);
  light.shadow.bias = -0.0005;
  light.shadow.normalBias = 0.02;
  light.shadow.camera.near = 1;
  light.shadow.camera.far = EVENING.reach;
  light.target.position.copy(local(centreX, top, front + REACH));
  holder.add(light, light.target);
  holder.updateMatrixWorld(true);
  light.userData.strength = eveningStrength(light);

  // The glow strip, hanging just under the bar's front edge and facing the room — the
  // underside itself is hidden from anywhere a visitor looks.
  const glow = flatPlane(width, GLOW_DEPTH, glowCanvas(), THREE.AdditiveBlending);
  glow.name = 'Lamp_glow';
  glow.rotation.x = 0;
  glow.position.copy(local(centreX, lamp.min.y - GLOW_DEPTH * 0.3, front + 0.2));
  holder.add(glow);

  Object.assign(lamp_, { holder, light, environment, local });

  // The light, the glow strip and the reflector's glow faded in and out (the first time
  // snapped). The holder stays shown by day with its light at 0: hiding it changes the
  // scene's count of lights, and three then recompiles every material's shader — the
  // long stall the theme switch used to have.
  const glowMaterial = glow.material;
  const glowOpacity = glowMaterial.opacity;
  const reflectorGlow = new THREE.Color(EVENING.reflector);
  let lit = 0;
  let on = 0;
  let stopFade = null;
  let first = true;
  const set = (amount) => {
    lit = amount;
    light.intensity = light.userData.strength * amount;
    glowMaterial.opacity = glowOpacity * amount;
    reflector?.material.emissive?.copy(reflectorGlow).multiplyScalar(amount);
  };
  /** Fades the bar's light to `on` (1 or 0). */
  function go(target) {
    on = target;
    stopFade?.();
    if (first) {
      first = false;
      set(on);
      environment.refreshShadows();
      return;
    }
    const from = lit;
    stopFade = fade(FADE_MS, (t) => set(from + (on - from) * t));
  }
  const useTheme = (theme) => go(theme === 'dark' ? 1 : 0);
  useTheme(currentTheme());
  onThemeChange(useTheme);
  // Its own click, or the remote's, turns it on and off (`main.js`).
  bar.userData.toggleLight = () => go(1 - on);

  return holder;
}

/** A flat, unlit, see-through plane lying face up, drawing `canvas`; never picked. */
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
