import * as THREE from 'three';
import { onCanvasClick, setPointer } from '../canvasClick.js';

/**
 * Makes the props themselves clickable, not just their labels.
 *
 * Only readable props and the guitar and cube glow on hover.
 *
 * The hover target is recomputed off the last pointer position, at most every `HOVER_MS` and
 * only when the pointer or the view has moved, so a fast sweep across the desk costs a
 * few casts, not one a frame. The *click* casts again on
 * release rather than trusting that frame's answer: the two are only the same when a
 * frame has been drawn in between, which is not guaranteed on a backgrounded tab, on a
 * throttled one, or when press and release fall inside a single frame.
 *
 * A click here means a press and release in roughly the same place: orbiting the room
 * is a drag on the same canvas, and letting go of a drag over a prop must not open it —
 * nor, once a section is open, close it.
 */

/** The least time between two hover casts while the pointer or the view moves, in ms. */
const HOVER_MS = 50;

export function setupPicking({
  anchors, camera, canvas, model, outlines, guitarObject, cubeObject, onCube, swallow = [], props = () => [],
  onOpen, onHover, onDismiss, onMiss, onScreenClick, onScreenHover,
}) {
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const targets = Object.entries(anchors).map(([key, anchor]) => ({ key, object: anchor.object }));

  let hovered = null;
  /** The guitar or cube when hovered. */
  let hoveredProp = null;
  let inside = false;
  let enabled = true;
  let reading = null;
  /** The prop being read and its screen's plane, if it has one — see `castReading()`. */
  let readPlane = null;
  /** What the last hover cast was made from — see `update()`. */
  const castFrom = {
    at: 0, pointer: new THREE.Vector2(NaN, NaN), view: new THREE.Matrix4(), projection: new THREE.Matrix4(),
  };
  /**
   * Where the pointer last landed on the prop being read, in that plane's UVs.
   *
   * Kept because the wheel needs it and a wheel is not a cast: `index.js` has to know
   * which column of a window the pointer is over before it can decide what to scroll,
   * and the once-a-frame cast in `update()` has already worked that out.
   */
  let screenUv = null;

  /** Puts an event's position into the -1..1 space the raycaster wants. */
  const track = (event) => {
    setPointer(pointer, canvas, event);
    inside = true;
  };

  canvas.addEventListener('pointermove', track);
  canvas.addEventListener('pointerleave', () => {
    inside = false;
    castFrom.pointer.set(NaN, NaN);
  });
  onCanvasClick(canvas, (event) => {
    // Cast from where the pointer actually is now. `hovered` is a frame's worth of
    // stale, and on a click that lands between two frames it is still null.
    track(event);

    // While a section is open the room is not browsable, but the props are still
    // reachable: another readable prop is opened outright, the way a dock button
    // does it, and a click on anything else puts the camera back.
    if (!enabled) {
      const { key, hit, swallowed } = cast();
      // The one thing still live while reading: a window drawn on the prop's own
      // screen, whose rows are clicked where they are. Only for the prop being read —
      // clicking a monitor from across the room has to fly to it, not pick a row off
      // it, which is the hop below.
      if (key && key === reading && onScreenClick?.(key, hit)) return;
      if (key && key !== reading) {
        onOpen(key);
        return;
      }
      // Something with a click of its own (the magazine, the guitar…) answers that
      // click itself; the camera stays on what is being read.
      if (swallowed) return;
      if (reading && key !== reading) onDismiss();
      return;
    }

    const { key, prop, swallowed } = cast();
    if (prop && prop === cubeObject) return onCube();
    if (key) onOpen(key);
    // A click on nothing readable brings the room back to its overview — unless it was
    // on something with a click of its own (the guitar), which is not nothing.
    else if (!swallowed) onMiss?.();
  });

  /** Recasts from the last pointer position and moves the rim if it landed elsewhere. */
  const update = () => {
    // A window on a screen being read keeps its own hover, so a row lights under the
    // pointer even though the room's rims are off.
    if (!enabled) {
      if (!reading) return;
      const { key, hit } = inside ? castReading() : { key: null, hit: null };
      screenUv = key === reading ? hit.uv : null;
      // The whole hit, not just its UV: a section read off a group of props — the wall
      // frames — needs to know *which* mesh the pointer is on, which the UV cannot say.
      const onRow = onScreenHover?.(reading, key === reading ? hit : null);
      canvas.style.cursor = onRow ? 'pointer' : '';
      return;
    }

    // The cast runs the ray through the whole room's triangles, so it is skipped while neither the pointer nor the view
    // has moved, and run at most every `HOVER_MS` while they do.
    if (inside) {
      const now = performance.now();
      const still = pointer.equals(castFrom.pointer)
        && camera.matrixWorld.equals(castFrom.view)
        && camera.projectionMatrix.equals(castFrom.projection);
      if (still || now - castFrom.at < HOVER_MS) return;
      castFrom.at = now;
      castFrom.pointer.copy(pointer);
      castFrom.view.copy(camera.matrixWorld);
      castFrom.projection.copy(camera.projectionMatrix);
    }
    const { key, prop } = inside ? cast() : { key: null, prop: null };
    if (key === hovered && prop === hoveredProp) return;

    const keyChanged = key !== hovered;
    hovered = key;
    hoveredProp = prop;
    outlines.hover(hovered ? anchors[hovered].object : prop);

    canvas.style.cursor = hovered || prop ? 'pointer' : '';
    if (keyChanged) onHover?.(hovered);
  };

  /**
   * What the pointer is on: the nearest thing drawn under it (`nearestHit()`) and what
   * that belongs to — a readable prop (`key`), the guitar or cube (`prop`), or anything with
   * a click of its own (`swallowed`, `props()` among them). The room is cast whole so that
   * whatever is in front answers: a figurine before a display, the desk before the Mac
   * Pro. The hit carries the UV a window on a prop's screen needs to turn a click into a row.
   */
  function cast() {
    raycaster.setFromCamera(pointer, camera);
    const hit = nearestHit(raycaster, model);
    const live = props();
    // Walked up from the mesh, so the innermost owner wins should one hold another.
    for (let o = hit?.object; o; o = o.parent) {
      const target = targets.find((t) => t.object === o);
      if (target) return { key: target.key, prop: null, swallowed: false, hit };
      if (o === guitarObject || o === cubeObject) return { key: null, prop: o, swallowed: true, hit };
      if (swallow.includes(o) || live.includes(o)) return { key: null, prop: null, swallowed: true, hit };
    }
    return { key: null, prop: null, swallowed: false, hit };
  }

  /**
   * `cast()` for the hover while a section is open, run every frame: only the prop being
   * read can answer it, so only that is cast against — its screen's plane alone when it
   * shows a window (the plane `screen.js` hangs `userData.page` on), else the prop. Casting
   * every readable prop each frame ran the ray through the displays', the Mac Pro's and
   * the MacBook's whole models while a row was hovered, and the window stuttered with it.
   * A click still casts against them all (`cast()`), since it may open another prop.
   */
  function castReading() {
    const target = targets.find((t) => t.key === reading);
    if (!target) return { key: null, hit: null };
    // Found again whenever the screen is painted afresh, which replaces the plane.
    if (readPlane?.key !== reading || !contains(target.object, readPlane.plane ?? target.object)) {
      let plane = null;
      target.object.traverse((node) => {
        if (!plane && node.userData.page) plane = node;
      });
      readPlane = { key: reading, plane };
    }
    raycaster.setFromCamera(pointer, camera);
    const { plane } = readPlane;
    const hit = (plane ? raycaster.intersectObject(plane, false) : raycaster.intersectObject(target.object, true))[0];
    return hit ? { key: reading, hit } : { key: null, hit: null };
  }

  /**
   * While a section is open the props are no longer live: the room is being read, not
   * browsed, and a stray rim behind the sidebar only distracts. The prop being read
   * keeps its own, held lit by `index.js`.
   */
  /** Which prop is being read, so a click off it can be told from a click on it. */
  const setReading = (key) => {
    reading = key ?? null;
  };

  const setEnabled = (value) => {
    enabled = value;
    // Back to browsing: the next frame casts afresh, even if nothing has moved.
    castFrom.pointer.set(NaN, NaN);
    if (value) {
      onScreenHover?.(reading, null);
      screenUv = null;
    }
    if (!value && (hovered || hoveredProp)) {
      outlines.hover(null);
      hovered = null;
      hoveredProp = null;
      canvas.style.cursor = '';
      onHover?.(null);
    }
  };

  return {
    update,
    setEnabled,
    setReading,
    get hovered() { return hovered; },
    get screenUv() { return screenUv; },
  };
}

/**
 * The nearest hit of `raycaster` on what is drawn under `root`. Things in the room that
 * draw nothing — a hidden node or one under it, an invisible material — are passed
 * through rather than taken for what is in front; a mesh that must never take a click
 * (a glow, a shadow overlay) says so with `raycast = () => {}`, as `lampLight.js` does.
 */
export function nearestHit(raycaster, root) {
  return raycaster.intersectObject(root, true).find((hit) => {
    const { material } = hit.object;
    if ((Array.isArray(material) ? material[hit.face?.materialIndex] : material)?.visible === false) return false;
    for (let o = hit.object; o; o = o.parent) if (!o.visible) return false;
    return true;
  }) ?? null;
}

/** Whether `node` sits anywhere under `root`. */
export function contains(root, node) {
  for (let o = node; o; o = o.parent) {
    if (o === root) return true;
  }
  return false;
}
