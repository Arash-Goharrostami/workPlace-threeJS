/**
 * A short tween for the Paralives look's light ↔ dark switch (`environment.js`, the
 * lamps): calls `step(t)` once a frame with `t` easing from 0 to 1 over `ms`, the last
 * call at exactly 1. Returns a function that stops it where it is, so a second switch
 * before the first is done can start from wherever the first left off.
 */
export function fade(ms, step) {
  const frame = typeof requestAnimationFrame === 'function'
    ? requestAnimationFrame
    : (callback) => setTimeout(callback, 16);
  const cancelFrame = typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : clearTimeout;
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const start = now();
  let handle = 0;
  let stopped = false;
  const tick = () => {
    if (stopped) return;
    const t = Math.min(1, (now() - start) / ms);
    // Smoothstep: a soft start and a soft landing.
    step(t * t * (3 - 2 * t));
    if (t < 1) handle = frame(tick);
  };
  tick();
  return () => {
    stopped = true;
    cancelFrame(handle);
  };
}

/** How long the Paralives look's light ↔ dark switch takes, in ms. */
export const FADE_MS = 700;
