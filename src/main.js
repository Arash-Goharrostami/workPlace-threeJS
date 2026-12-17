import './canvasCompat.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { setupEnvironment } from './environment.js';
import { UP } from './shadowBake.js';
import { TIER, LOW, QUALITY, adaptiveResolution } from './quality.js';
import { loadModel } from './loadModel.js';
import { setMaxAnisotropy } from './textures.js';
import { useRenderer } from './gltfLoader.js';
import { setupResume } from './resume/index.js';
import { HOME_VIEW, NARROW, TABLET, introView, placeView } from './homeView.js';
import { createGuitarSound, setupGuitarStrum } from './guitarStrum.js';
import { setupMagazine } from './magazine.js';
import { setupMouseClick } from './mouseClick.js';
import { setupMugClick } from './mugClick.js';
import { setupClickSound } from './clickSound.js';
import { setupPencilNudge } from './pencilNudge.js';
import { hop, propsMoving, pulse, setupPropClick, spin, swing } from './propClick.js';
import { ui } from './overlay.js';
import { useRenderLook } from './renderLook.js';
import { forgetTheme } from './theme.js';

// The room has two modes. By default it is a resume: the props themselves are the
// interface, and clicking one opens a section. `?debug` swaps that for the authoring tools — the
// wireframe/grid panel and the drag-a-prop editor the scene was arranged with. Those are
// pulled in with `import()` below, so Vite keeps them (and TransformControls, Stats) in a
// chunk of their own that the resume never downloads.
const DEBUG = import.meta.env.DEV && new URLSearchParams(window.location.search).has('debug');
/**
 * How far the orbit may tilt outside debug mode, in degrees of polar angle — 90 is eye
 * level, smaller is higher up. Both views the room rests at must fit between them: the
 * desk view (`INTRO_VIEW`, ~83°) and the wide shot the view button goes back up to
 * (`HOME_VIEW`, 61°). A floor under the desk view clamps the camera off it the moment
 * the opening flight lands, and from there the camera cannot find its way out.
 */
const LOWEST_POLAR = 96;
const HIGHEST_POLAR = 35;
// How long the camera sits still, in ms, before the intro card returns (see the
// `controls` `change` listener below) and, on a phone, before the room starts its
// own slow idle pan (see `resume/idleOrbit.js`) — one delay for both, so tuning it
// tunes when the room comes back to life either way.
const INTRO_RETURN_MS = 2500;
document.body.classList.toggle('is-debug', DEBUG);
// The resume's chrome stays hidden from the first frame until the opening click (see
// `ui.begin()`); added here rather than after the load, or it flashes during the fade.
document.body.classList.toggle('begin', !DEBUG);

// A failure that reaches the page is written onto the overlay rather than only the
// console — on a phone there is no console to read, and a dark page says nothing.
// Only the first is shown; whatever follows is a consequence of it.
//
// Only while the room is loading, though. The overlay covers everything, and Safari
// raises errors that break nothing — a ResizeObserver that ran a second pass, a sound
// the browser would not start without a tap — which once the room was up put the
// error card over a room that worked. After the load they are logged, not shown.
// A failure that does reach the overlay also forgets the kept theme (`forgetTheme()`),
// so a reload starts in the device's own rather than in the one that may have failed.
let reported = false;
let roomUp = false;
/** Errors Safari and Chrome raise that say nothing is wrong with the room. */
const HARMLESS = /ResizeObserver loop|NotAllowedError|AbortError|play\(\) request was interrupted|^Script error\.?$/i;
/** `fatal` is for what leaves the room unusable whenever it happens — a lost context. */
function report(message, fatal = false) {
  if (HARMLESS.test(message)) {
    console.warn('[workplace]', message);
    return;
  }
  if (roomUp && !fatal) {
    console.error('[workplace]', message);
    return;
  }
  if (reported) return;
  reported = true;
  console.error('[workplace]', message);
  forgetTheme();
  ui.error(message);
}
window.addEventListener('error', (e) => report(e.message ? `Something broke: ${e.message}` : 'Script error.'));
window.addEventListener('unhandledrejection', (e) => {
  const reason = e.reason?.message ?? String(e.reason);
  if (e.reason?.name && HARMLESS.test(e.reason.name)) {
    console.warn('[workplace]', reason);
    return;
  }
  report(`Something failed to load: ${reason}`);
});

// Asked for before the renderer is made, so a device without WebGL (or one whose GPU is
// blocklisted by its browser) gets told, instead of three throwing into the dark.
const probe = document.createElement('canvas');
if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) {
  throw new Error('This browser or device cannot run WebGL, which the room needs to draw.');
}

// The viewport can report 0 while the page is still hidden (e.g. an embedded
// preview pane), which would poison camera.aspect with NaN — always clamp to 1.
const viewportSize = () => ({
  width: Math.max(1, window.innerWidth),
  height: Math.max(1, window.innerHeight),
});

// The frame is the tab's whole cost, so it is kept as small as it can be without
// showing: a 1.5× cap instead of a Retina 2× is 44% fewer pixels a frame, and at that
// density the pixel ratio already hides the edges MSAA was paying for — it is only
// switched on for the low-DPR screens that would otherwise show them. Both come from
// the device's tier (`quality.js`): a weak one starts at 1× with no MSAA at all.
console.info(`[quality] tier ${TIER}`);
let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    antialias: QUALITY.antialias && window.devicePixelRatio < 1.5,
    powerPreference: 'high-performance',
  });
} catch (error) {
  throw new Error(`The graphics context could not be created — ${error.message}`);
}
// A phone short on memory drops the context instead of erroring; three resumes if the
// browser hands it back, but the user should know why the room went black meanwhile.
renderer.domElement.addEventListener('webglcontextlost', () => {
  report('The device ran out of graphics memory and the room went dark. Reload to try again.', true);
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, QUALITY.pixelRatio));
setMaxAnisotropy(renderer);
useRenderer(renderer);
renderer.setSize(viewportSize().width, viewportSize().height);
renderer.outputColorSpace = THREE.SRGBColorSpace;
// Tone mapping and the shadow filter, as the look in force has them (`renderLook.js`).
useRenderLook(renderer);
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(50, viewportSize().width / viewportSize().height, 0.1, 1000);
camera.position.set(6, 4, 6);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.autoRotateSpeed = 0.8;
// The desk view's drag sense, mouse and touch alike. The wide shot and an open prop
// set their own each frame — see the per-state clamp in `resume/flight.js`.
controls.rotateSpeed = -1;

const environment = setupEnvironment(scene, renderer);
let stats = null;
if (DEBUG) {
  import('./debugPanel.js').then(({ setupDebugPanel }) => {
    stats = setupDebugPanel({ scene, camera, controls, environment, renderer });
  });
}

// The shadow map is cached (see environment.js), so it is drawn once the room and
// every prop it loads have settled — all of which the promise waits on.
// Both the editor and the resume's anchors are built from the props the scene
// actually ended up with, so neither can be set up before the load resolves.
let resume = null;
loadModel({ scene, camera, controls, environment, ui }).then((model) => {
  environment.refreshShadows();
  if (!model) {
    forgetTheme();
    return;
  }
  roomUp = true;
  // The floor, the walls and the desk top read their shadows from a bake (`shadowBake.js`).
  const floor = model.getObjectByName('floor');
  const middle = floor && new THREE.Box3().setFromObject(floor).getCenter(new THREE.Vector3());
  environment.bake.add(floor, { facing: UP });
  for (const name of ['wall1', 'wall2']) environment.bake.add(model.getObjectByName(name), { toward: middle });
  environment.bake.add(model.getObjectByName('Desk_replacement'), { facing: UP, material: 'desk_wood_top' });
  // In both modes: the guitar answers a click whatever else the room is doing — except
  // while the camera is down on it, where `guitarPlay.js` plays it instead.
  const guitarSound = createGuitarSound();
  setupGuitarStrum({
    camera, canvas: renderer.domElement, guitar: model.getObjectByName('Guitar_on_stand'),
    sound: guitarSound, enabled: () => !(resume?.playingGuitar ?? false),
  });
  // …and so does the magazine, turning a page.
  setupMagazine({ camera, canvas: renderer.domElement, model });
  // …and the mouse, clicking and shifting a little on its pad.
  setupMouseClick({
    camera, canvas: renderer.domElement, mouse: model.getObjectByName('Magic_Mouse'),
    onMoved: () => environment.refreshShadows(),
  });
  // …and the mug, with a click of its own.
  setupMugClick({ camera, canvas: renderer.domElement, mug: model.getObjectByName('Blender_mug') });
  // …and the headphones and both HomePods, with a chat chime: koiroylers' "live chat",
  // cut to its first 1.40 s (the rest was silence), mono at 64 kbps; the original is in
  // `tmp/books/`.
  setupClickSound({
    camera, canvas: renderer.domElement, url: 'audio/liveChat.mp3',
    objects: ['AirPods_Max', 'HomePod_mini', 'HomePod_mini_2'].map((name) => model.getObjectByName(name)),
  });
  // …and the Pencil, shifting and turning a little where it lies.
  setupPencilNudge({
    camera, canvas: renderer.domElement, pencil: model.getObjectByName('Apple_Pencil'),
    onMoved: () => environment.refreshShadows(),
  });
  // …and every other prop, which had nothing to say: a hop, or a flare of its glow where
  // a cable holds it (or, on the receiver, the multimeter stands on it); each lamp turns
  // itself on and off (`userData.toggleLight`, set by its module; the remote works the
  // ScreenBar), the chair spins round and the telescope swings on its mount.
  const toggleLight = (object) => object?.traverse((node) => node.userData.toggleLight?.());
  const lamp = (react, of = (object) => object) => (object) => react(object) && toggleLight(of(object));
  const screenbar = () => model.getObjectByName('BenQ_ScreenBar_Halo');
  const reactions = {
    Desk_lamp: lamp(hop), Screenbar_remote: lamp(hop, screenbar), BenQ_ScreenBar_Halo: lamp(pulse), Wall_lamp: lamp(pulse),
    Chair01_Chair: spin, Telescope: swing,
    Mac_Pro: pulse, '3D_printer': pulse, Soldering_kit: pulse, Soldering_station: pulse, Radio_receiver: pulse,
  };
  for (const name of [
    'Hollow_Knight', 'Hornet', 'Filament_spools', 'Screwdriver_case', 'Screwdriver_loose', 'Multimeter',
    'Oscilloscope', 'Sticky_note_1', 'Sticky_note_2', 'Apple_Watch_SE', 'Magic_Keyboard', 'Magic_Trackpad',
  ]) reactions[name] = hop;
  const propClick = setupPropClick({
    camera, canvas: renderer.domElement, model,
    props: Object.entries(reactions).map(([name, react]) => ({ name, react })),
    enabled: () => !(resume?.playingGuitar ?? false),
  });
  printer = model.getObjectByName('3D_printer');
  // The printer's motors need a gesture before a browser lets them be heard.
  const startPrinter = () => printer?.userData.startSound?.(camera);
  if (DEBUG) {
    import('./editor.js').then(({ setupEditor }) => {
      setupEditor({ scene, camera, renderer, controls, model, environment });
    });
    renderer.domElement.addEventListener('pointerdown', startPrinter, { once: true });
  } else {
    // The orbit does not go below this — the camera never sinks under the desk's
    // level. Set before the flight is built, since it keeps these limits as the room's
    // own and puts them back whenever nothing is open. Debug mode has no floor.
    controls.maxPolarAngle = THREE.MathUtils.degToRad(LOWEST_POLAR);
    // The view stays on what the flight framed: a shift-drag or a two-finger drag would
    // slide the target off it, and only edit mode has a reason to.
    controls.enablePan = false;
    // Set up first, so the flight's overview is the wide view the room loaded at; the
    // opening click then flies down to the desk, and "back" still returns to the room.
    resume = setupResume({
      scene, camera, renderer, controls, model,
      onSound: (muted) => printer?.userData.setSoundMuted?.(muted),
      // Down on a prop, the printer drops to a murmur; back in the room it comes up.
      onFocus: (down) => {
        printer?.userData.setSoundDucked?.(down);
        resolution.reading(down);
      },
      idleMs: INTRO_RETURN_MS,
      guitarSound,
      props: propClick.objects,
    });
    // Parked high over the room while the welcome card is up, so that Start reveals the
    // camera sinking to the home view, with the prompt opening while it still settles.
    parkAbove(environment.bounds);
    ui.welcome().then(() => {
      descent = startDescent(environment.bounds);
      // The descent is the first stretch drawn at full rate: the watch on the frame
      // time opens with it.
      resolution.start();
      setTimeout(() => {
        // Worked out on the click, not at load, so a phone turned meanwhile gets its own framing.
        // A click may skip the prompt while the descent is still moving the camera; the
        // intro flight waits for it to land rather than steer against it.
        ui.begin().then(() => descentLanded).then(() => {
          startPrinter();
          resume.intro(placeView(environment.bounds, camera, introView()));
          // Turned or resized across a breakpoint, the desk is framed again for the new
          // shape. Media queries report after the resize steps, so the aspect is current.
          const reframe = () => resume.reframe(placeView(environment.bounds, camera, introView()));
          for (const query of [NARROW, TABLET]) query.addEventListener('change', reframe);
        });
      }, PROMPT_AT);
    });
  }
});

/**
 * The opening descent: from `HIGH_VIEW` down to `HOME_VIEW` over `DESCENT_SECONDS`. The
 * start is pulled well back and only a little above the home angle, so the ride in is a
 * long approach rather than a drop from overhead.
 */
const HIGH_VIEW = { ...HOME_VIEW, polar: 48, zoom: 1.9 };
const DESCENT_SECONDS = 3.4;
/** When, in ms from the descent's start, the begin prompt opens. */
const PROMPT_AT = 1600;
const smoothstep = (t) => t * t * t * (t * (t * 6 - 15) + 10);

/** Puts the camera up at `HIGH_VIEW`, controls off so a drag cannot move it from there. */
function parkAbove(box) {
  const { position, target } = placeView(box, camera, HIGH_VIEW);
  camera.position.copy(position);
  controls.target.copy(target);
  controls.enabled = false;
}

/**
 * Returns an `update()` that eases the camera from where it is down to `HOME_VIEW`
 * over `DESCENT_SECONDS`, then hands the controls back.
 */
function startDescent(box) {
  const from = { position: camera.position.clone(), target: controls.target.clone() };
  const to = placeView(box, camera, HOME_VIEW);
  const startedAt = performance.now();
  return {
    update() {
      const t = Math.min((performance.now() - startedAt) / 1000 / DESCENT_SECONDS, 1);
      const e = smoothstep(t);
      camera.position.lerpVectors(from.position, to.position, e);
      controls.target.lerpVectors(from.target, to.target, e);
      if (t === 1) {
        controls.enabled = true;
        descent = null;
        landDescent();
        // Landed on the home view: from here the wheel only goes closer and the orbit
        // no higher than `HIGHEST_POLAR`. Locked now and not before, since the room's
        // limits are applied every frame and either cap set earlier would have hauled
        // the camera off its descent, which starts above and beyond both.
        resume?.lockZoomOut(THREE.MathUtils.degToRad(HIGHEST_POLAR));
      }
    },
  };
}

/**
 * Sizes the canvas to the viewport — only when something changed. Setting a canvas's
 * width, even to the value it has, throws its WebGL buffer away and allocates another,
 * and iOS fires `resize` each time Safari's toolbar grows or shrinks, and the observer
 * below on any layout change: on a phone short of memory, every one of those was a
 * fresh buffer.
 */
let sized = '';
function handleResize() {
  const { width, height } = viewportSize();
  const key = `${width}x${height}@${renderer.getPixelRatio()}`;
  if (key === sized) return;
  sized = key;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
  fitDrawingBuffer();
}

/**
 * Lowers the pixel ratio when the browser gave a smaller drawing buffer than asked
 * for. WebGL lets it, short of memory, and three goes on drawing to the size it asked
 * for — so only a corner of the picture landed in the buffer, and an iPhone showed the
 * room cut off at the right and the bottom. The ratio is taken down by the shortfall,
 * so the viewport matches the buffer: the room is drawn whole, a little softer.
 */
function fitDrawingBuffer() {
  const gl = renderer.getContext();
  const canvas = renderer.domElement;
  if (!canvas.width || !canvas.height) return;
  const short = Math.min(gl.drawingBufferWidth / canvas.width, gl.drawingBufferHeight / canvas.height);
  if (short >= 0.999) return;
  const ratio = renderer.getPixelRatio() * short;
  console.warn(`[quality] drawing buffer ${gl.drawingBufferWidth}×${gl.drawingBufferHeight} for a ${canvas.width}×${canvas.height} canvas — pixel ratio down to ${ratio.toFixed(2)}`);
  renderer.setPixelRatio(ratio);
  sized = `${viewportSize().width}x${viewportSize().height}@${renderer.getPixelRatio()}`;
}

window.addEventListener('resize', handleResize);
// The safety net under the tier: the pixel ratio steps down while frames run long.
const resolution = adaptiveResolution(renderer, (ratio) => {
  renderer.setPixelRatio(ratio);
  handleResize();
});
// Catches the case where the page is laid out after the first frame.
new ResizeObserver(handleResize).observe(document.body);

// Frame time for the props that move on their own — the printer's job, for now.
const clock = new THREE.Clock();
let printer = null;
let descent = null;
/** Resolves once the opening descent has reached the home view. */
let landDescent = null;
const descentLanded = new Promise((resolve) => { landDescent = resolve; });

// Frame pacing. The scene is never still — the printer's carriage runs and the view
// leans with the pointer — so it cannot render on demand, but it need not render at the
// display's full rate either. Idle, it draws at `IDLE_FPS`; while something is actually
// moving the camera (a drag, a flight, the opening descent, a recent pointer) it goes
// back to every frame. `dt` is still the real clock delta, so nothing moves slower.
// 20 rather than 30: idle frames are most of what the GPU draws while the room is only
// looked at (~4 ms each), and the printer's carriage still reads as smooth at 20.
const IDLE_FPS = LOW ? 15 : 20;
const IDLE_INTERVAL = 1000 / IDLE_FPS;
/** How long after the last pointer move the full rate is held, in ms. */
const ACTIVE_HOLD = 1000;
let lastFrameAt = 0;
let activeUntil = 0;
let piecesWereMoving = false;
let dragging = false;
const touch = () => { activeUntil = performance.now() + ACTIVE_HOLD; };
renderer.domElement.addEventListener('pointermove', touch, { passive: true });
// `pointerdown` and `wheel` are real contact — a finger landing, a scroll — and also
// cancel the idle pan (see `idleOrbit.js`); a bare `pointermove` is just the mouse
// drifting over the canvas with no button down, which on a desktop resized narrow
// fires constantly and would never let the pan run at all.
renderer.domElement.addEventListener('pointerdown', () => { touch(); resume?.pokeIdle(); }, { passive: true });
renderer.domElement.addEventListener('wheel', () => { touch(); resume?.pokeIdle(); }, { passive: true });
controls.addEventListener('start', () => { dragging = true; resume?.pokeIdle(); });
controls.addEventListener('end', () => { dragging = false; touch(); resume?.pokeIdle(); });

// The intro blurb steps aside while the room is being orbited — down and out on the
// first move, back once the camera has been still for `INTRO_RETURN_MS`: on a phone
// as the droplet it first arrived as, on a desktop back up the way it went. Only the
// user's own orbiting counts: a flight or the descent also moves the camera through
// `controls.update()`, but the card is not its to hide.
// The first name's width in its own ems, for the surname's slide up beside it (see
// `body.orbiting` in index.html). A ratio, so it holds mid-transition too; taken once
// the font is in, and again if the viewport changes the size it is set at.
const measureName = () => {
  const first = document.querySelector('#intro h1 .first');
  if (!first) return;
  const em = first.getBoundingClientRect().width / parseFloat(getComputedStyle(first).fontSize);
  document.getElementById('intro').style.setProperty('--first-em', em.toFixed(3));
};
document.fonts?.ready.then(measureName) ?? measureName();
window.addEventListener('resize', measureName);
let introReturn = 0;
controls.addEventListener('change', () => {
  if (!controls.enabled || descent !== null || (resume?.isFlying() ?? false)) return;
  if (!document.body.classList.contains('orbiting')) {
    document.body.classList.add('orbiting');
    resume?.blurb.dismiss();
  }
  clearTimeout(introReturn);
  introReturn = setTimeout(() => {
    document.body.classList.remove('orbiting');
    resume?.blurb.reopen();
  }, INTRO_RETURN_MS);
});
const isActive = (now) =>
  dragging || now < activeUntil || descent !== null || (resume?.isBusy() ?? false) || propsMoving();

// Nothing is drawn while the tab is hidden, and the clock is reset on the way back so
// the printer does not get handed the whole absence as one step.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) clock.getDelta();
});

renderer.setAnimationLoop(() => {
  if (document.hidden) return;
  const now = performance.now();
  const active = isActive(now);
  if (!active && now - lastFrameAt < IDLE_INTERVAL) return;
  // Only a frame drawn hard on the last is a measure of what one costs.
  if (active && now - lastFrameAt < 100) resolution.frame(now - lastFrameAt);
  lastFrameAt = now;
  const dt = Math.min(clock.getDelta(), 0.1);
  printer?.userData.update?.(dt);
  // Before `controls.update()`: a flight writes the camera position that the damping
  // in `controls` then settles.
  descent?.update();
  resume?.update(dt);
  // The shadow maps are cached (`refreshShadows()`): while chess pieces glide they are
  // redrawn each frame, and once more on the frame they land, or the shadows stay behind.
  // The bake waits for the landing: the gliding shadows fall on the board, which is live.
  // A clicked prop's hop or spin (`propClick.js`) the same.
  const piecesMoving = (resume?.piecesMoving() ?? false) || propsMoving();
  if (piecesMoving || piecesWereMoving) environment.refreshShadows({ rebake: !piecesMoving });
  piecesWereMoving = piecesMoving;
  controls.update();
  environment.bake.update();
  renderer.render(scene, camera);
  stats?.update();
});

// Handy for debugging from the browser console. `resume` is filled in once the room
// has loaded, and stays null in `?debug` mode.
window.__viewer = { renderer, scene, camera, controls, get resume() { return resume; } };
