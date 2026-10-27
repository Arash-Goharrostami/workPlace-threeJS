import '../canvasCompat.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { setupEnvironment } from '../environment.js';
import { currentTheme, onThemeChange } from '../theme.js';
import { setMaxAnisotropy } from '../textures.js';
import { useRenderer } from '../gltfLoader.js';
import { createSketchOutline } from '../sketchOutline.js';
import { OBJECTS } from './objects.js';

/**
 * The object lab: one prop at a time, on the room's paper and under the room's lights,
 * without the room. For working out a prop's look in a second instead of loading the
 * whole scene to see it.
 *
 * Development only. `lab.html` is not among the pages `vite.config.js` builds, and this
 * stops here if it ever finds itself in a production bundle all the same.
 */
if (!import.meta.env.DEV) throw new Error('The object lab is development-only.');


const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
// The room's settings, so a prop looks here as it will there.
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.8;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
setMaxAnisotropy(renderer);
useRenderer(renderer);
document.getElementById('stage').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 5000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.autoRotateSpeed = 1.5;

const environment = setupEnvironment(scene, renderer);
const outline = createSketchOutline(renderer);

/** Where the current object hangs; emptied on every switch. */
const stage = new THREE.Group();
scene.add(stage);

const ui = {
  picker: document.getElementById('object'),
  outline: document.getElementById('outline'),
  dark: document.getElementById('dark'),
  wireframe: document.getElementById('wireframe'),
  rotate: document.getElementById('rotate'),
  stats: document.getElementById('stats'),
  status: document.getElementById('status'),
};

for (const { id, label } of OBJECTS) ui.picker.add(new Option(label, id));

/** Drops whatever is on the stage and frees its GPU memory. */
function clearStage() {
  stage.traverse((node) => {
    if (!node.isMesh) return;
    node.geometry.dispose();
    for (const mat of [].concat(node.material)) mat.dispose();
  });
  stage.clear();
}

/** Sits `object` on the origin, its foot on y = 0, and points the camera at it. */
function frame(object) {
  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object);
  const centre = box.getCenter(new THREE.Vector3());
  object.position.x -= centre.x;
  object.position.z -= centre.z;
  object.position.y -= box.min.y;
  object.updateMatrixWorld(true);

  box.setFromObject(object);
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

  environment.fitToBounds(box);
}

let loading = 0;

async function show(id) {
  const entry = OBJECTS.find((object) => object.id === id) ?? OBJECTS[0];
  ui.picker.value = entry.id;
  const url = new URL(window.location.href);
  url.searchParams.set('object', entry.id);
  history.replaceState(null, '', url);

  const ticket = ++loading;
  clearStage();
  ui.status.textContent = `Loading ${entry.label}…`;
  const started = performance.now();
  try {
    const object = await entry.load(stage);
    if (ticket !== loading) return;
    if (object && object.parent !== stage) stage.add(object);
    frame(object ?? stage);
    applyWireframe();
    ui.status.textContent = `${entry.label} — ${Math.round(performance.now() - started)} ms`;
  } catch (error) {
    console.error(error);
    ui.status.textContent = `${entry.label} failed: ${error.message}`;
  }
}

function applyWireframe() {
  stage.traverse((node) => {
    if (!node.isMesh) return;
    for (const mat of [].concat(node.material)) mat.wireframe = ui.wireframe.checked;
  });
}

ui.picker.addEventListener('change', () => show(ui.picker.value));
ui.wireframe.addEventListener('change', applyWireframe);
// The backdrop starts as the room's own paper, from the device theme, so the lab shows
// what a visitor on this machine would see; the box flips it to check the other.
ui.dark.checked = currentTheme() === 'dark';
ui.dark.addEventListener('change', () => environment.usePaper(ui.dark.checked ? 'dark' : 'light'));
onThemeChange((theme) => {
  ui.dark.checked = theme === 'dark';
});
ui.rotate.addEventListener('change', () => {
  controls.autoRotate = ui.rotate.checked;
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// A prop that settles after load (a full model swapped in behind its lite) moves no
// light, but its shadow still has to be drawn again; cheap at this size, so every frame.
renderer.shadowMap.autoUpdate = true;

let frames = 0;
let fps = 0;
let since = performance.now();
renderer.setAnimationLoop(() => {
  controls.update();
  renderer.render(scene, camera);
  // Read before the outline pass, which resets the counters with draws of its own.
  const { triangles, calls } = renderer.info.render;
  if (ui.outline.checked) outline.render(scene, camera);

  frames++;
  const now = performance.now();
  if (now - since >= 500) {
    fps = Math.round((frames * 1000) / (now - since));
    frames = 0;
    since = now;
    ui.stats.textContent = `${triangles.toLocaleString()} triangles · ${calls} draw calls · ${fps} fps`;
  }
});

// Handy from the console, as `__viewer` is in the room.
window.__lab = { renderer, scene, camera, controls, stage, outline, show };

show(new URLSearchParams(window.location.search).get('object'));
