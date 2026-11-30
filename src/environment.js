import * as THREE from 'three';
import { QUALITY, TIER } from './quality.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { currentTheme, onThemeChange } from './theme.js';
import { currentLook } from './look.js';
import { paletteFor } from './palette.js';
import { fade, FADE_MS } from './fade.js';

/**
 * How much of the ambient fill light is let through. Below 1 the shadows deepen
 * without the key light's highlights moving, which is the only way to make shadows
 * read darker across the whole scene at once.
 */
const AMBIENT_FILL = 0.78;

/**
 * The paper the room is drawn on, by the device's theme (`theme.js`): white on a light
 * device, and on a dark one a deep slate rather than black, so the black ink at an
 * object's edge still parts it from the paper. `ground` is the hemisphere light's lower
 * colour, which follows the paper, so an underside reads as shaded on either.
 */
export const PAPER = {
  light: { background: 0xffffff, ground: 0x8a8f99 },
  dark: { background: 0x1f2226, ground: 0x1c1f26 },
};

/**
 * The key light's shadow map is sized by the device's tier (`quality.js`): a GPU pays
 * for every shadow texel sampled, and 1024² is soft enough for a scene seen on a
 * 6-inch screen at a quarter of the fill-rate of the desktop's 2048²; a weak device
 * gets 512².
 */
const SHADOW_MAP_SIZE = QUALITY.shadowMap;

/**
 * How wide the key light's shadow edge is blurred, in shadow-map texels, by look. Only
 * the PCF filter reads it (`renderLook.js` gives the Paralives look that one); the
 * sketch look's is three's default. Fewer texels on a smaller map cover about as much
 * of the room, so a weaker tier gets a narrower radius for much the same softness.
 */
/**
 * The Paralives look's overhead light (`overhead` below): its shadow's blur in texels by
 * tier — very wide, since it stands for the sky's light being blocked, which has no edge
 * — and its map's size against the key's.
 */
const OVERHEAD_RADIUS = { high: 8, mid: 6, low: 4 }[TIER];
const OVERHEAD_MAP = Math.max(512, SHADOW_MAP_SIZE / 2);

const SHADOW_RADIUS = {
  sketch: 1,
  paralives: { high: 4, mid: 3, low: 2 }[TIER],
};

/** The key's strength for `rig`: the sun by day, the moon (if any) by night. */
const keyLevel = (rig) => (rig.daylight ? rig.keyIntensity : rig.moon ?? 0);

/**
 * The lights of each look, by theme. The sketch look's are flat paint under a white sun,
 * filled thinly so a shadow reads as one. The Paralives look's (`docs/paralivesStyle.md`,
 * "Light") come from the palette: a warm key, a strong sky-over-floor fill — its
 * material (`paralivesMaterial.js`) is lit by that fill, not by the IBL, so the fill is
 * what keeps a shadow side at about two thirds of the lit one — a faint warm bounce off
 * the floor, and shadows caught in the theme's shadow tint rather than black.
 *
 * `daylight` false is the night: the key and the bounce are off, and the lamps light
 * the room (`lampLight.js`) — unless the rig has a `moon`: then the key stays on at that
 * strength in the night's colour, a moonlight through the window that gives the room
 * its shape and its real shadows (the desk's on the floor and on what is under it),
 * which the fill, casting none, cannot.
 */
const RIGS = {
  sketch(theme) {
    const paper = PAPER[theme] ?? PAPER.light;
    return {
      background: paper.background,
      sky: 0xaebbd4,
      ground: paper.ground,
      hemi: 0.3 * AMBIENT_FILL,
      key: 0xffffff,
      keyIntensity: 1.6,
      bounce: null,
      environment: AMBIENT_FILL,
      shadow: 0x000000,
      shadowOpacity: 0.42,
      daylight: theme !== 'dark',
    };
  },
  paralives(theme) {
    const palette = paletteFor(theme);
    const dark = theme === 'dark';
    return {
      background: palette.paper,
      sky: palette.skyLight,
      ground: palette.groundLight,
      // Most of the fill comes from above through `overhead`, which is shadowed, so
      // under the desk stays dark; the rest, unshadowed, from the hemisphere.
      hemi: dark ? 0.2 : 0.45,
      overhead: dark ? 0.38 : 0.55,
      key: palette.keyLight,
      keyIntensity: 1.4,
      // A faint blue moon through the window at night, kept above the fill so what is
      // under the desk stays in its shade.
      moon: 0.85,
      bounce: palette.groundLight,
      bounceIntensity: 0.25,
      // Only what is still on a stock material uses it, the screens among them.
      environment: 0.5,
      shadow: palette.shadow,
      shadowOpacity: 0.25,
      daylight: !dark,
    };
  },
};

/**
 * Image-based lighting from three's built-in room environment (no external HDR
 * file needed) plus a hemisphere fill and a shadow-casting key light, as `look`
 * (`look.js`) has them in `RIGS`. Returns handles the caller needs once the model
 * bounds are known.
 */
export function setupEnvironment(scene, renderer, { look = currentLook() } = {}) {
  const rigOf = RIGS[look] ?? RIGS.sketch;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  // The paper the room is drawn on.
  scene.background = new THREE.Color();
  scene.fog = null;

  // The IBL and the hemisphere are what fill the shadows in. In the sketch look both
  // are held under full strength so a shadow reads as a shadow rather than a faint
  // smudge — turn them up and the shadows wash out, not the highlights.
  const hemi = new THREE.HemisphereLight();
  scene.add(hemi);

  const key = new THREE.DirectionalLight();
  // The Paralives look's light from above: part of the fill, in the sky's colour, but
  // casting a very soft shadow, so whatever has something over it — the floor and the
  // things under the desk, under the shelf, under the chair — gets less of it, as it
  // would of a room's ambient light. The hemisphere fill casts no shadow at all, and the
  // sun and moon come in low through the window and under the open desk. Kept in the
  // scene in both themes, so the count of lights never changes (see `usePaper()`).
  const overhead = look === 'paralives' ? new THREE.DirectionalLight() : null;
  if (overhead) {
    overhead.castShadow = true;
    overhead.shadow.mapSize.set(OVERHEAD_MAP, OVERHEAD_MAP);
    overhead.shadow.bias = -0.0005;
    overhead.shadow.normalBias = 0.03;
    overhead.shadow.radius = OVERHEAD_RADIUS;
    scene.add(overhead, overhead.target);
  }
  // Light off the floor, opposite the key and below it; no shadow of its own.
  const bounce = new THREE.DirectionalLight();
  scene.add(bounce);
  scene.add(bounce.target);

  /**
   * Puts the room on the paper of `theme`, and its lights in that theme's colours. At
   * night the room has no light of its own: the key light — the sun whose shadows slant
   * across the walls — is off, and the ScreenBar over the main display is the light
   * instead (`lampLight.js`).
   *
   * The Paralives look fades from one to the other (`fade.js`) rather than snapping,
   * after the first time. Its key and bounce are never hidden, only dimmed to 0: a
   * change in the count of lights makes three recompile every material's shader, which
   * stalled the switch for whole seconds.
   */
  let first = true;
  let stopFade = null;
  function usePaper(theme) {
    if (look === 'paralives' && !first) {
      fadeTo(rigOf(theme));
      return;
    }
    first = false;
    const rig = rigOf(theme);
    scene.background.set(rig.background);
    scene.environmentIntensity = rig.environment;
    hemi.color.set(rig.sky);
    hemi.groundColor.set(rig.ground);
    hemi.intensity = rig.hemi;
    if (overhead) {
      overhead.color.set(rig.sky);
      overhead.intensity = rig.overhead ?? 0;
    }
    key.color.set(rig.key);
    key.intensity = keyLevel(rig);
    key.visible = look === 'paralives' || rig.daylight;
    bounce.visible = look === 'paralives' ? rig.bounce !== null : rig.daylight && rig.bounce !== null;
    if (!rig.daylight) bounce.intensity = 0;
    if (rig.bounce !== null && rig.daylight) {
      bounce.color.set(rig.bounce);
      bounce.intensity = rig.bounceIntensity;
    }
    ground.material.color.set(rig.shadow);
    ground.material.opacity = rig.shadowOpacity;
    refreshShadows();
  }

  /** Fades every colour and light of the rig to `rig` (see `usePaper()`). */
  function fadeTo(rig) {
    stopFade?.();
    const bounceOn = rig.daylight && rig.bounce !== null;
    const from = {
      background: scene.background.clone(),
      sky: hemi.color.clone(),
      ground: hemi.groundColor.clone(),
      hemi: hemi.intensity,
      overhead: overhead?.intensity ?? 0,
      environment: scene.environmentIntensity,
      key: key.color.clone(),
      keyIntensity: key.visible ? key.intensity : 0,
      bounce: bounce.color.clone(),
      bounceIntensity: bounce.visible ? bounce.intensity : 0,
      shadow: ground.material.color.clone(),
      shadowOpacity: ground.material.opacity,
    };
    const to = {
      background: new THREE.Color(rig.background),
      sky: new THREE.Color(rig.sky),
      ground: new THREE.Color(rig.ground),
      key: new THREE.Color(rig.key),
      keyIntensity: keyLevel(rig),
      bounce: new THREE.Color(rig.bounce ?? from.bounce),
      bounceIntensity: bounceOn ? rig.bounceIntensity : 0,
      shadow: new THREE.Color(rig.shadow),
    };
    const mix = (a, b, t) => a + (b - a) * t;
    stopFade = fade(FADE_MS, (t) => {
      scene.background.lerpColors(from.background, to.background, t);
      hemi.color.lerpColors(from.sky, to.sky, t);
      hemi.groundColor.lerpColors(from.ground, to.ground, t);
      hemi.intensity = mix(from.hemi, rig.hemi, t);
      if (overhead) {
        overhead.color.copy(hemi.color);
        overhead.intensity = mix(from.overhead, rig.overhead ?? 0, t);
      }
      scene.environmentIntensity = mix(from.environment, rig.environment, t);
      key.color.lerpColors(from.key, to.key, t);
      key.intensity = mix(from.keyIntensity, to.keyIntensity, t);
      bounce.color.lerpColors(from.bounce, to.bounce, t);
      bounce.intensity = mix(from.bounceIntensity, to.bounceIntensity, t);
      ground.material.color.lerpColors(from.shadow, to.shadow, t);
      ground.material.opacity = mix(from.shadowOpacity, rig.shadowOpacity, t);
      if (t === 1) stopFade = null;
    });
  }

  key.castShadow = true;
  key.shadow.mapSize.set(SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = SHADOW_RADIUS[look] ?? SHADOW_RADIUS.sketch;
  scene.add(key);
  scene.add(key.target);

  // A stand-in shadow catcher for a room with no floor of its own. Once the room's own
  // shadow overlays are laid (`addRoomShadows()`), it is hidden (`hideGround()`): all it
  // could still show is what falls outside the room — the walls' shadows by day, the
  // lamp's past the room's open front at night.
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShadowMaterial({ opacity: 0.42 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  usePaper(currentTheme());
  onThemeChange(usePaper);

  // The shadow map is rendered on demand, not every frame. Nothing in this scene
  // moves except the camera, and a camera move does not change a shadow — so the map
  // is drawn when the geometry and lights settle and then left alone.
  //
  // **Anything that moves a light or adds geometry has to call `refreshShadows()`, or
  // its shadow silently will not appear.**
  renderer.shadowMap.autoUpdate = false;
  // A mobile browser drops the WebGL context when the tab is backgrounded for long enough;
  // three rebuilds its own state on restore, but the cached map above is gone with it.
  renderer.domElement.addEventListener('webglcontextrestored', () => refreshShadows());

  const grid = new THREE.GridHelper(1, 20, 0x4a5162, 0x2b303b);
  grid.material.transparent = true;
  grid.material.opacity = 0.55;
  grid.visible = false;
  scene.add(grid);

  /** Redraws the cached shadow map — see `shadowMap.autoUpdate` above. */
  function refreshShadows() {
    renderer.shadowMap.needsUpdate = true;
  }

  /** The box the rig was last fitted to — what the debug panel's Copy view measures against. */
  let bounds = null;
  /** A point the sun comes from (`lightFrom()`), or null for the rig's own corner. */
  let sunFrom = null;

  /** Scale the light rig, floor and grid to the loaded model's bounds. */
  function fitToBounds(box) {
    bounds = box.clone();
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const radius = Math.max(size.length() / 2, 1e-3);

    // The sun: from `sunFrom`'s side, out and up from the middle, or else from the
    // rig's own corner. The bounce comes off the floor on the far side from it.
    const toward = sunFrom
      ? new THREE.Vector3(sunFrom.x - center.x, 0, sunFrom.z - center.z).normalize()
      : null;
    if (toward && toward.lengthSq() > 0) {
      key.position.copy(center).addScaledVector(toward, radius * 1.5);
      key.position.y = center.y + radius * 1.2;
      bounce.position.copy(center).addScaledVector(toward, -radius);
    } else {
      key.position.set(center.x + radius, box.max.y + radius * 1.4, center.z + radius);
      bounce.position.set(center.x - radius, box.min.y + radius * 0.3, center.z - radius);
    }
    bounce.position.y = box.min.y + radius * 0.3;
    key.target.position.copy(center);
    bounce.target.position.copy(center);
    // Straight down, leaning a little, so a wall's edge does not fall as a line.
    overhead?.position.set(center.x + radius * 0.15, center.y + radius * 2, center.z + radius * 0.1);
    overhead?.target.position.copy(center);

    for (const light of [key, overhead]) {
      if (!light) continue;
      const cam = light.shadow.camera;
      cam.left = -radius * 1.4;
      cam.right = radius * 1.4;
      cam.top = radius * 1.4;
      cam.bottom = -radius * 1.4;
      cam.near = radius * 0.05;
      cam.far = radius * 6;
      cam.updateProjectionMatrix();
    }

    ground.scale.setScalar(radius * 8);
    ground.position.set(center.x, box.min.y, center.z);

    grid.scale.setScalar(radius * 4);
    grid.position.set(center.x, box.min.y + radius * 0.001, center.z);

    // The key light and its shadow camera both just moved.
    refreshShadows();
  }

  function dispose() {
    pmrem.dispose();
  }

  /** Hides the stand-in ground once the room catches its own shadows, so none leave it. */
  function hideGround() {
    ground.visible = false;
    refreshShadows();
  }

  /**
   * Has the sun come from `point`'s side of the room (the window), across the floor,
   * from now on: kept, so every later `fitToBounds()` keeps it too.
   */
  function lightFrom(point) {
    sunFrom = point.clone();
    if (bounds) fitToBounds(bounds);
  }

  return { grid, fitToBounds, lightFrom, refreshShadows, hideGround, dispose, usePaper, get bounds() { return bounds; } };
}
