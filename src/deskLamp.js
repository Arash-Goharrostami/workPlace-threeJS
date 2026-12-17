import * as THREE from 'three';
import { currentTheme, onThemeChange } from './theme.js';
import { fade, FADE_MS } from './fade.js';
import { QUALITY, LOW } from './quality.js';
import { poseDeskLamp } from './deskLampPose.js';

/**
 * The desk lamp (`Desk_lamp` in `instruments.js`): its arm re-posed (`deskLampPose.js`)
 * with the head over the chess board, where the candle used to stand, and lit at night,
 * out by day — a glowing bulb in its shade and a spot light out of the shade's mouth,
 * faded with the theme like the candle was.
 *
 * In the model's own frame (deskLamp.glb's scene) as it comes, before the pose, measured
 * once off the shade's and the bulb's own parts: the shade is a cone whose axis runs
 * `AXIS` out of its mouth, and the model's bulb sits on that axis inside it. `BULB` is
 * its globe, which the white sphere covers; `SOURCE` is where the light comes from, just
 * past the bulb's tip — inside the globe it would be shadowed by the model's own bulb,
 * which is part of the lamp's mesh, while ~0.7 cm out is within the shadow camera's
 * near plane. All three are carried by the head's move.
 */
const BULB = { at: [-0.51, 67.92, -17.99], radius: 3.4, color: 0xffffff };
const SOURCE = [-1.5, 64.39, -19.59];
const AXIS = [-0.247, -0.883, -0.399];

/**
 * The spot: `intensity` is what it gives at `aim` cm away, about the board (scaled by
 * `decay`, as the candle's was); it fades to nothing at `reach`. Cool white, a wide pool
 * with a long soft edge. The bulb is ~134 cm above the floor, so `reach` under that keeps
 * the floor dark under and beside the desk; the shadow stops it on whatever is under the
 * top and nearer (the shelf, the stool). `aim` is the posed bulb's distance to the desk
 * along the beam, which lands between the board and the mat.
 */
const LIGHT = { color: 0xf2f6ff, intensity: 5, aim: 48, reach: 110, decay: 1, angle: 62, penumbra: 0.6 };

/**
 * The lit opening: a flat disc just inside the shade's mouth (its rim is 10.6 across the
 * radius), facing out along `AXIS` and drawn from that side only, so it shows only where
 * you can see into the shade — a camera-facing halo showed all round the shade, as if the
 * light came through the metal. In the model's units (~0.73 cm).
 */
const MOUTH = { at: [-1.87, 63.26, -19.98], radius: 10.2, color: 0xf2f6ff, opacity: 0.85 };

/** Poses the lamp, then lights it. Called once it is fitted, so the pose leaves the
 *  fit (and so edit mode's readout) where the unposed lamp put it. */
export function dressDeskLamp(model) {
  const head = poseDeskLamp(model);
  const place = ([x, y, z]) => new THREE.Vector3(x, ...(head ? head.point([y, z]) : [y, z]));
  const axis = new THREE.Vector3(...AXIS);
  if (head) axis.applyAxisAngle(new THREE.Vector3(1, 0, 0), THREE.MathUtils.degToRad(head.turn));
  lightDeskLamp(model, place(BULB.at), place(SOURCE), place(MOUTH.at), axis);
}

function lightDeskLamp(model, at, source, mouth, axis) {
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(BULB.radius, 16, 12),
    new THREE.MeshBasicMaterial({ color: BULB.color, toneMapped: false }),
  );
  bulb.name = 'Desk_lamp_bulb';
  bulb.position.copy(at);
  // Hung on the room, not the lamp: a click through the mouth must reach the lamp (`nearestHit()`).
  bulb.raycast = () => {};
  model.add(bulb);

  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(MOUTH.radius, 48),
    new THREE.MeshBasicMaterial({
      map: glowTexture(),
      color: MOUTH.color,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      side: THREE.FrontSide,
    }),
  );
  glow.name = 'Desk_lamp_glow';
  glow.raycast = () => {};
  glow.position.copy(mouth);
  // A circle faces +z; turned to face out of the mouth.
  glow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis);
  model.add(glow);

  // A weak GPU gets the bulb without its light, as the candle did.
  const light = !LOW
    ? new THREE.SpotLight(LIGHT.color, 0, LIGHT.reach, THREE.MathUtils.degToRad(LIGHT.angle), LIGHT.penumbra, LIGHT.decay)
    : null;
  if (light) {
    light.name = 'Desk_lamp_light';
    light.position.copy(source);
    // Children of the model, so the beam follows the lamp when it is moved.
    light.target.position.copy(source).addScaledVector(axis, 20);
    light.castShadow = true;
    // The tier's full map: the wide cone spreads it thin, and the desk's shadow edge shows it.
    const mapSize = Math.max(512, QUALITY.shadowMap);
    light.shadow.mapSize.set(mapSize, mapSize);
    light.shadow.bias = -0.0005;
    light.shadow.normalBias = 0.02;
    light.shadow.camera.near = 1;
    light.shadow.camera.far = LIGHT.reach;
    model.add(light, light.target);
  }
  const strength = LIGHT.intensity * LIGHT.aim ** LIGHT.decay;

  let stopFade = null;
  let first = true;
  const set = (amount) => {
    // The bulb grown and shrunk rather than faded: toggling `transparent` would recompile it.
    bulb.visible = glow.visible = amount > 0.001;
    bulb.scale.setScalar(amount);
    glow.material.opacity = MOUTH.opacity * amount;
    // Never removed, only dimmed to 0: a change in the count of lights recompiles every
    // material's shader (see `fadeTheme()` in `lampLight.js`).
    if (light) light.intensity = strength * amount;
  };
  let lit = 0;
  let on = 0;
  /** Fades the lamp to `on` (1 or 0); the first time snapped. */
  const go = (target) => {
    on = target;
    stopFade?.();
    if (first) {
      first = false;
      set((lit = on));
      return;
    }
    const start = lit;
    stopFade = fade(FADE_MS, (t) => set((lit = start + (on - start) * t)));
  };
  // The theme sets it (on at night), and its own click flips it (`main.js`).
  const useTheme = (theme) => go(theme === 'dark' ? 1 : 0);
  useTheme(currentTheme());
  onThemeChange(useTheme);
  model.userData.toggleLight = () => go(1 - on);
}

/** A white radial falloff for the mouth, tinted by its material: brightest at the bulb,
 *  still lit at the rim so the whole opening reads as lit. */
function glowTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.4, 'rgba(255,255,255,0.55)');
  gradient.addColorStop(1, 'rgba(255,255,255,0.2)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
