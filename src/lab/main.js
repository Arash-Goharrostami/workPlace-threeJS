import '../canvasCompat.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { setupEnvironment } from '../environment.js';
import { currentTheme, onThemeChange } from '../theme.js';
import { setMaxAnisotropy } from '../textures.js';
import { useRenderer } from '../gltfLoader.js';
import { createSketchOutline } from '../sketchOutline.js';
import { setLook } from '../look.js';
import { useRenderLook } from '../renderLook.js';
import { OBJECTS } from './objects.js';

/**
 * The object lab: one prop at a time, on the room's paper and under the room's lights,
 * without the room. For working out a prop's look in a second instead of loading the
 * whole scene to see it.
 *
 * "Compare looks" splits the stage in two: the object in the sketch look on the left
 * (with its ink) and in the Paralives look on the right (`look.js`), loaded twice and
 * turned by the one pair of controls, each under its own look's lights.
 *
 * Development only. `lab.html` is not among the pages `vite.config.js` builds, and this
 * stops here if it ever finds itself in a production bundle all the same.
 */
if (!import.meta.env.DEV) throw new Error('The object lab is development-only.');


/**
 * One half of the stage: a renderer of its own with the room's settings, so a prop looks
 * here as it will there, and a scene under the room's lights in `look` (`environment.js`)
 * with a group the object hangs in (emptied on every switch).
 */
function createView(look) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  useRenderLook(renderer, look);
  setMaxAnisotropy(renderer);
  document.getElementById('stage').appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 5000);
  const environment = setupEnvironment(scene, renderer, { look });
  // A prop that settles after load (a full model swapped in behind its lite) moves no
  // light, but its shadow still has to be drawn again; cheap at this size, so every frame.
  renderer.shadowMap.autoUpdate = true;
  const stage = new THREE.Group();
  scene.add(stage);
  return { renderer, scene, camera, environment, stage };
}

/** The sketch look, and the whole stage while not comparing. */
const left = createView('sketch');
useRenderer(left.renderer);
/** The Paralives look, made the first time the compare is asked for. */
let right = null;
const { renderer, scene, camera } = left;

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.autoRotateSpeed = 1.5;

const outline = createSketchOutline(renderer);

const ui = {
  picker: document.getElementById('object'),
  outline: document.getElementById('outline'),
  compare: document.getElementById('compare'),
  dark: document.getElementById('dark'),
  wireframe: document.getElementById('wireframe'),
  rotate: document.getElementById('rotate'),
  stats: document.getElementById('stats'),
  status: document.getElementById('status'),
};

for (const { id, label } of OBJECTS) ui.picker.add(new Option(label, id));

/** Drops whatever is on `group` and frees its GPU memory. */
function clearStage(group) {
  group.traverse((node) => {
    if (!node.isMesh) return;
    node.geometry.dispose();
    for (const mat of [].concat(node.material)) mat.dispose();
  });
  group.clear();
}

/** The halves in use: the left alone, or both while comparing. */
function views() {
  return ui.compare.checked && right ? [left, right] : [left];
}

/** Sits `object` on the origin, its foot on y = 0, and fits `view`'s lights to it. */
function place(object, view) {
  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object);
  const centre = box.getCenter(new THREE.Vector3());
  object.position.x -= centre.x;
  object.position.z -= centre.z;
  object.position.y -= box.min.y;
  object.updateMatrixWorld(true);
  view.environment.fitToBounds(box.setFromObject(object));
}

/** Places `object` in the left view (`place()`) and points the camera at it. */
function frame(object) {
  place(object, left);
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const radius = size.length() / 2;
  const target = box.getCenter(new THREE.Vector3());
  // Three-quarters from the front, a little above — the way a prop is usually seen.
  const distance = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.1;
  camera.position.copy(target).add(new THREE.Vector3(0.6, 0.35, 1).normalize().multiplyScalar(distance));
  camera.near = distance / 100;
  camera.far = distance * 20;
  camera.updateProjectionMatrix();
  controls.target.copy(target);
  controls.update();
}

/** Loads `entry` into `view` in `look`, and returns what to frame. */
async function loadInto(view, entry, look) {
  setLook(look);
  try {
    const object = await entry.load(view.stage);
    if (object && object.parent !== view.stage) view.stage.add(object);
    return object ?? view.stage;
  } finally {
    setLook('sketch');
  }
}

let loading = 0;

async function show(id) {
  const entry = OBJECTS.find((object) => object.id === id) ?? OBJECTS[0];
  ui.picker.value = entry.id;
  const url = new URL(window.location.href);
  url.searchParams.set('object', entry.id);
  if (ui.compare.checked) url.searchParams.set('compare', '1');
  else url.searchParams.delete('compare');
  history.replaceState(null, '', url);

  const ticket = ++loading;
  clearStage(left.stage);
  if (right) clearStage(right.stage);
  ui.status.textContent = `Loading ${entry.label}…`;
  const started = performance.now();
  try {
    // One after the other, not together: each load paints itself in the look in force
    // when its model arrives (`sketchObject()`), and that is one value for both.
    const object = await loadInto(left, entry, 'sketch');
    if (ticket !== loading) return;
    frame(object);
    if (ui.compare.checked) {
      const twin = await loadInto(right, entry, 'paralives');
      if (ticket !== loading) return;
      place(twin, right);
    }
    applyWireframe();
    ui.status.textContent = `${entry.label} — ${Math.round(performance.now() - started)} ms`;
  } catch (error) {
    console.error(error);
    ui.status.textContent = `${entry.label} failed: ${error.message}`;
  }
}

function applyWireframe() {
  for (const view of views()) {
    view.stage.traverse((node) => {
      if (!node.isMesh) return;
      for (const mat of [].concat(node.material)) mat.wireframe = ui.wireframe.checked;
    });
  }
}

/** Halves the stage while comparing, or gives the left view all of it. */
function layout() {
  const comparing = ui.compare.checked;
  document.body.classList.toggle('comparing', comparing);
  const width = comparing ? Math.floor(window.innerWidth / 2) : window.innerWidth;
  for (const view of [left, right]) {
    if (!view) continue;
    view.renderer.domElement.hidden = view === right && !comparing;
    view.camera.aspect = width / window.innerHeight;
    view.camera.updateProjectionMatrix();
    view.renderer.setSize(width, window.innerHeight);
  }
}

function setCompare(on) {
  ui.compare.checked = on;
  if (on && !right) {
    right = createView('paralives');
    right.environment.usePaper(ui.dark.checked ? 'dark' : 'light');
  }
  if (!on && right) clearStage(right.stage);
  layout();
  show(ui.picker.value);
}

ui.picker.addEventListener('change', () => show(ui.picker.value));
ui.wireframe.addEventListener('change', applyWireframe);
// The backdrop starts as the room's own paper, from the device theme, so the lab shows
// what a visitor on this machine would see; the box flips it to check the other.
ui.dark.checked = currentTheme() === 'dark';
ui.dark.addEventListener('change', () => {
  for (const view of views()) view.environment.usePaper(ui.dark.checked ? 'dark' : 'light');
});
ui.compare.addEventListener('change', () => setCompare(ui.compare.checked));
onThemeChange((theme) => {
  ui.dark.checked = theme === 'dark';
});
ui.rotate.addEventListener('change', () => {
  controls.autoRotate = ui.rotate.checked;
});

window.addEventListener('resize', layout);

let frames = 0;
let fps = 0;
let since = performance.now();
renderer.setAnimationLoop(() => {
  controls.update();
  renderer.render(scene, camera);
  // Read before the outline pass, which resets the counters with draws of its own.
  const { triangles, calls } = renderer.info.render;
  if (ui.outline.checked) outline.render(scene, camera);
  // The right half is seen through the left's camera, so the two turn as one.
  let twin = '';
  if (ui.compare.checked && right) {
    right.camera.position.copy(camera.position);
    right.camera.quaternion.copy(camera.quaternion);
    right.camera.near = camera.near;
    right.camera.far = camera.far;
    right.camera.updateProjectionMatrix();
    right.renderer.render(right.scene, right.camera);
    const info = right.renderer.info.render;
    twin = ` | ${info.triangles.toLocaleString()} triangles · ${info.calls} draw calls`;
  }

  frames++;
  const now = performance.now();
  if (now - since >= 500) {
    fps = Math.round((frames * 1000) / (now - since));
    frames = 0;
    since = now;
    ui.stats.textContent = `${triangles.toLocaleString()} triangles · ${calls} draw calls${twin} · ${fps} fps`;
  }
});

// Handy from the console, as `__viewer` is in the room.
window.__lab = { left, get right() { return right; }, controls, outline, show };

const params = new URLSearchParams(window.location.search);
ui.picker.value = OBJECTS.find((object) => object.id === params.get('object'))?.id ?? OBJECTS[0].id;
setCompare(params.get('compare') === '1');
