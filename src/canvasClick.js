import * as THREE from 'three';

const CLICK_SLOP = 4;

/** Each listener tracks its own press so registration order and independent hits are preserved. */
export function onCanvasClick(canvas, handle, enabled = () => true) {
  let pressed = null;
  canvas.addEventListener('pointerdown', (event) => {
    pressed = { x: event.clientX, y: event.clientY };
  });
  canvas.addEventListener('pointerup', (event) => {
    const from = pressed;
    pressed = null;
    if (!from || !enabled()) return;
    if (Math.hypot(event.clientX - from.x, event.clientY - from.y) > CLICK_SLOP) return;
    handle(event);
  });
}

export function setPointer(pointer, canvas, event) {
  const rect = canvas.getBoundingClientRect();
  pointer.set(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    -((event.clientY - rect.top) / rect.height) * 2 + 1
  );
}

export function onRayClick(canvas, camera, handle, enabled) {
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  onCanvasClick(canvas, (event) => {
    setPointer(pointer, canvas, event);
    raycaster.setFromCamera(pointer, camera);
    handle(raycaster);
  }, enabled);
}

/** Test only the given objects. Other room geometry does not block these clicks. */
export function onObjectClick(canvas, camera, objects, handle, enabled) {
  onRayClick(canvas, camera, (raycaster) => {
    if (raycaster.intersectObjects(objects, true).length) handle();
  }, enabled);
}
