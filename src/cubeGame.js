import * as THREE from 'three';
import { createPuzzle, faces, faceMove } from './cubePuzzle.js';
import { deskHeight, restingPose } from './cubeRest.js';
import { cubeSound } from './cubeSound.js';
import { markSeen } from './seen.js';
import './cubeGame.css';

export function createCubeGame(cube, camera, canvas, onExit) {
  const hud = document.createElement('aside');
  hud.className = 'cube-game';
  hud.setAttribute('aria-label', 'Game controls');
  hud.innerHTML = `
    <div class="cube-info surface">
      <span>Moves <b>0</b></span>
      <span>Time <b>00:00</b></span>
      <span role="status"></span>
    </div>
    <div class="cube-actions">
      <button class="nav-btn surface" data-undo disabled>Undo</button>
      <button class="nav-btn surface" data-view>Reset view</button>
      <button class="nav-btn surface" data-shuffle>Shuffle</button>
      <button class="nav-btn surface" data-exit>Exit ×</button>
    </div>`;
  document.body.append(hud);
  const find = selector => hud.querySelector(selector);
  const [moves, time] = hud.querySelectorAll('b');
  const status = find('[role=status]');
  const shuffle = find('[data-shuffle]');
  const undo = find('[data-undo]');
  const puzzle = createPuzzle(cube);
  const { root } = puzzle;
  const rest = cube.position.clone();
  const raised = cube.parent.worldToLocal(cube.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 10, 0)));
  const restRotation = root.quaternion.clone();
  const surfaceY = deskHeight(cube, root);
  let finishTurn, changed = false;
  const parentRotation = root.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
  const view = new THREE.Quaternion();
  const returnFrom = new THREE.Quaternion();
  const targetPosition = root.getWorldPosition(new THREE.Vector3());
  targetPosition.y += 10;
  let active = false, lift = 0, animation;
  hud.hidden = true;

  function resetView() {
    root.quaternion.copy(view);
  }

  function rotate(axis, angle) {
    // Convert camera-space drags to the GLB parent's local axes.
    axis.applyQuaternion(camera.quaternion).applyQuaternion(parentRotation);
    root.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, angle));
  }
  find('[data-view]').onclick = resetView;

  let playing = false, turning = false, started, timer, drag;
  const history = [];
  function tick() {
    const seconds = Math.floor((performance.now() - started) / 1000);
    time.textContent = [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
  }
  function stop() {
    clearInterval(timer);
    started = null;
    playing = false;
    drag = null;
  }
  function ready() {
    stop();
    history.length = 0;
    moves.textContent = '0';
    time.textContent = '00:00';
    playing = true;
    undo.disabled = true;
    status.textContent = 'Swipe a layer to turn it';
  }

  function animateTurn(move, duration, done) {
    turning = shuffle.disabled = undo.disabled = true;
    const animate = puzzle.begin(move);
    finishTurn = () => animate(1);
    changed = true;
    cubeSound.ready().then(() => { if (active && turning) cubeSound.turn(); });
    const from = performance.now();
    function frame(now) {
      const t = THREE.MathUtils.clamp((now - from) / duration, 0, 1);
      animate(t * t * (3 - 2 * t));
      if (t < 1) {
        animation = requestAnimationFrame(frame);
        return;
      }
      finishTurn = null;
      turning = shuffle.disabled = false;
      undo.disabled = !history.length;
      done();
    }
    animation = requestAnimationFrame(frame);
  }

  shuffle.onclick = () => {
    if (turning) return;
    ready();
    status.textContent = 'Shuffling…';
    const sequence = puzzle.scramble();
    function next() {
      const { value, done } = sequence.next();
      if (done) {
        status.textContent = 'Make your first move to start the clock';
        return;
      }
      animateTurn(value, 120, next);
    }
    next();
  };

  function turn(move, backwards = false) {
    if (!playing || turning || !move) return;
    if (started === null) {
      moves.textContent = '0';
      time.textContent = '00:00';
      started = performance.now();
      timer = setInterval(tick, 200);
      status.textContent = 'Restore the cube’s shape';
      markSeen('rubik');
    }
    if (backwards) history.pop();
    else history.push(move);
    moves.textContent = Number(moves.textContent) + 1;
    animateTurn(backwards ? { ...move, dir: -move.dir } : move, 175, () => {
      if (!puzzle.solved()) return;
      tick();
      clearInterval(timer);
      started = null;
      history.length = 0;
      undo.disabled = true;
      status.textContent = 'Solved! Turn a layer or shuffle again.';
    });
  }
  undo.onclick = () => turn(history[history.length - 1], true);
  // Project a swipe onto the two tangent axes of the touched face.
  const ray = new THREE.Raycaster();
  function down(e) {
    if (drag || turning || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(
      2 * (e.clientX - rect.left) / rect.width - 1,
      1 - 2 * (e.clientY - rect.top) / rect.height
    ), camera);
    const hit = playing && ray.intersectObject(puzzle.root)[0];
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    if (!hit) return;
    Object.assign(drag, puzzle.pick(hit), { point: hit.point });
  };
  function move(e) {
    if (drag?.id !== e.pointerId) return;
    const delta = new THREE.Vector3(e.clientX - drag.x, drag.y - e.clientY, 0);
    if (!drag.piece) {
      rotate(new THREE.Vector3(0, 1, 0), delta.x * .012);
      rotate(new THREE.Vector3(1, 0, 0), -delta.y * .012);
      drag.x = e.clientX;
      drag.y = e.clientY;
      return;
    }
    if (delta.length() < 12) return;
    const normal = drag.normal;
    const axes = ['x', 'y', 'z'];
    if (normal.lengthSq() !== 1) return;
    const candidates = axes.filter(a => !normal[a]).map(axis => {
      const tangent = new THREE.Vector3();
      tangent[axis] = 1;
      const screen = tangent.clone().transformDirection(root.matrixWorld).add(drag.point).project(camera)
        .sub(drag.point.clone().project(camera));
      screen.x *= camera.aspect;
      screen.z = 0;
      const score = screen.normalize().dot(delta);
      return { score: Math.abs(score), spin: normal.clone().cross(tangent).multiplyScalar(Math.sign(score)) };
    });
    const spin = candidates.sort((a, b) => b.score - a.score)[0].spin;
    const axis = axes.find(a => spin[a]);
    if (axis) turn({ axis, layer: drag.piece.cell[axis], dir: spin[axis] });
    drag = null;
  };
  // Keep the room canvas as the only input surface. Intercept gestures before
  // OrbitControls and the desk's independent click listeners see them.
  function pointer(e) {
    if (!active || e.target !== canvas) return;
    e.stopImmediatePropagation();
    if (hud.hidden) return;
    if (e.type === 'pointerdown') down(e);
    else if (e.type === 'pointermove') move(e);
    else if (drag?.id === e.pointerId) drag = null;
  }
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture']) {
    window.addEventListener(type, pointer, true);
  }
  window.addEventListener('keydown', e => {
    if (!active || document.querySelector('#menu.is-open')) return;
    e.stopImmediatePropagation();
    if (e.key === 'Escape') return exit();
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const face = e.key.toUpperCase();
    if (Object.keys(faces).includes(face)) turn(faceMove(face, e.shiftKey));
  }, true);

  function exit(returnToRoom = true) {
    stop();
    active = false;
    hud.hidden = true;
    document.body.classList.remove('playing-cube');
    cancelAnimationFrame(animation);
    turning = shuffle.disabled = false;
    // Commit the current quarter turn, without starting another shuffle step.
    finishTurn?.();
    finishTurn = null;
    returnFrom.copy(root.quaternion);
    if (changed) {
      const pose = restingPose(cube, root, surfaceY);
      rest.copy(pose.position);
      restRotation.copy(pose.rotation);
      changed = false;
    }
    onExit(returnToRoom);
  }
  find('[data-exit]').onclick = () => exit();

  function anchor() {
    const tgt = targetPosition.clone();
    const distance = 19 / Math.min(1, camera.aspect * 1.35);
    const cam = tgt.clone().addScaledVector(new THREE.Vector3(.2, .38, 1).normalize(), distance);
    return { tgt, cam };
  }
  return {
    get active() { return active; },
    get moving() { return turning || !!drag || lift !== Number(active); },
    anchor, exit,
    enter() {
      active = true;
      cubeSound.ready();
      document.body.classList.add('playing-cube');
      const focus = anchor();
      view.copy(parentRotation)
        .multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(focus.cam, focus.tgt, camera.up)))
        .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(.46, -.58, 0)));
      return focus;
    },
    update(dt) {
      const target = Number(active);
      if (lift !== target) {
        lift = THREE.MathUtils.clamp(lift + (active ? 1 : -1) * dt * 1.6, 0, 1);
        const amount = lift * lift * (3 - 2 * lift);
        cube.position.lerpVectors(rest, raised, amount);
        // Lift clear of the desk before rotating, and level the support before landing.
        const spin = THREE.MathUtils.smoothstep(amount, .42, 1);
        root.quaternion.slerpQuaternions(restRotation, active ? view : returnFrom, spin);
      }
      if (!active || lift < 1 || !hud.hidden) return;
      hud.hidden = false;
      ready();
    },
  };
}
