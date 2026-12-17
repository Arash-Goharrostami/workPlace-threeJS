import { typePrompt } from './typingPrompt.js';
import { dropIn, jiggle } from './droplet.js';
import { PROFILE } from './resume/content.js';
import { audioObjectUrl } from './preload.js';
import { loadingCube } from './loadingCube.js';

const el = document.getElementById('overlay');
const text = document.getElementById('overlay-text');
const bar = document.getElementById('bar');
const track = document.getElementById('bar-track');
const welcomeName = document.getElementById('welcome-name');
const net = document.getElementById('net');
const cube = document.getElementById('loading-cube');
const welcomeGo = document.getElementById('welcome-go');
const title = document.getElementById('welcome-title');
const steps = [...document.querySelectorAll('#steps li')];
welcomeName.textContent = PROFILE.name;

const details = steps.map((step) => step.querySelector('.step-detail'));
/** The step in hand, and when it began — page start for the first, since nothing runs
 *  early enough to see the scripts begin. */
let current = 0;
let stepStart = 0;
const seconds = (ms) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`);

/**
 * Ticks off every step before `index`, adding the time each took to its detail (the last
 * one, Ready, gets the total), and marks `index` as the one in hand. Only moves forward:
 * a late progress call does not reopen a finished step.
 */
function reach(index) {
  if (index <= current) return;
  const now = performance.now();
  for (let i = current; i < index && i < steps.length; i += 1) {
    const time = i === steps.length - 1 ? `total ${seconds(now)}` : seconds(now - stepStart);
    details[i].textContent = [details[i].textContent, time].filter(Boolean).join(' · ');
    stepStart = now;
  }
  current = index;
  steps.forEach((step, i) => {
    step.classList.toggle('is-done', i < index);
    step.classList.toggle('is-active', i === index);
  });
}

// A finger taps; a mouse clicks. Pointer type, not screen width, is what tells — and the
// markup's own copy is written for a mouse.
const TOUCH = window.matchMedia('(pointer: coarse)').matches;
if (TOUCH) {
  for (const id of ['welcome-blurb', 'intro-hint']) {
    const line = document.getElementById(id);
    if (line) line.textContent = line.textContent.replace('Click', 'Tap').replace('click', 'tap');
  }
}

/**
 * The chime Start plays — `tmp/originals/audio/startup.mp3`, levelled and made mono:
 *     ffmpeg -i <original> -af loudnorm=I=-16 -ac 1 -b:a 96k -map_metadata -1 \
 *       -id3v2_version 0 -write_xing 1 public/audio/startup.mp3
 * Played from the click itself, so no browser has a reason to refuse it.
 */
export const STARTUP_URL = 'audio/startup.mp3';
const STARTUP_VOLUME = 0.45;
/** Over its last seconds the chime fades to nothing rather than stopping short. */
const STARTUP_FADE_SECONDS = 4;

/** Plays the chime, fading it out towards the end. */
function playStartup() {
  const chime = new Audio(audioObjectUrl(STARTUP_URL));
  chime.volume = STARTUP_VOLUME;
  chime.addEventListener('timeupdate', () => {
    const left = chime.duration - chime.currentTime;
    if (Number.isFinite(left) && left < STARTUP_FADE_SECONDS) {
      chime.volume = STARTUP_VOLUME * Math.max(left / STARTUP_FADE_SECONDS, 0);
    }
  });
  chime.play().catch(() => {});
}

/**
 * Bytes received and ping, from the browser's own timing of the load so far — no extra
 * requests. Bytes are what came over the wire (compressed, cache hits count nothing);
 * ping is the page request's time to first byte.
 */
function netStats() {
  const page = performance.getEntriesByType('navigation')[0];
  const entries = [page, ...performance.getEntriesByType('resource')].filter(Boolean);
  const bytes = entries.reduce((sum, e) => sum + (e.transferSize || 0), 0);
  const ping = page && page.responseStart > 0 ? page.responseStart - page.requestStart : null;
  return { bytes, ping };
}

/** Writes the connection so far under the card. */
function showNet() {
  const { bytes, ping } = netStats();
  const size = bytes < 1e6 ? `${Math.round(bytes / 1e3)} KB` : `${(bytes / 1e6).toFixed(1)} MB`;
  net.textContent = [
    bytes ? `Downloaded ${size}` : 'Loaded from cache',
    ping == null ? null : `Ping ${Math.round(ping)} ms`,
  ].filter(Boolean).join('  ·  ');
}
/** Live while the load runs; `welcome()` and `error()` stop it. */
const netTimer = setInterval(showNet, 500);

/** How many of the last props go in after the cube has been solved. */
const CUBE_TAIL = 3;
/** The least the solved cube rests before the card, however fast those props were. */
const CUBE_REST_MS = 1000;

export const ui = {
  /** The bar and, in words, how much is in and how much is still to come. */
  progress(fraction, loadedBytes, totalBytes) {
    // First call: the scripts are in, so the inline counter in `index.html` can stop and
    // the bar can start filling rather than sweeping.
    window.__scriptsDone?.();
    track.classList.remove('indeterminate');
    reach(1);
    const pct = Math.round(fraction * 100);
    if (current === 1) {
      details[1].textContent = totalBytes
        ? `${(loadedBytes / 1e6).toFixed(1)} / ${(totalBytes / 1e6).toFixed(1)} MB`
        : `${pct}%`;
    }
    bar.style.width = `${pct}%`;
    if (totalBytes) {
      const mb = (n) => (n / 1e6).toFixed(1);
      text.textContent = `Loading room… ${mb(loadedBytes)} of ${mb(totalBytes)} MB · ${pct}%`;
    } else {
      text.textContent = `Loading room… ${pct}%`;
    }
  },
  /** The second phase: the bar counts props placed rather than bytes, `label` the one in hand. */
  objects(done, total, label) {
    reach(2);
    if (current === 2) details[2].textContent = `${done} / ${total}`;
    bar.style.width = `${Math.round((done / total) * 100)}%`;
    // The cube's solve keeps step with this phase alone — the props going in — and
    // lands with the last few still to come, so their placing is its moment of rest.
    loadingCube.setProgress(done / Math.max(1, total - CUBE_TAIL));
    text.textContent = label
      ? `Placing ${label}… ${done} of ${total} objects`
      : `Placed ${total} objects`;
  },
  progressText(message) {
    text.textContent = message;
  },
  hide() {
    bar.style.width = '100%';
    el.classList.add('hidden');
  },
  /**
   * Once the room is in: the cube finishes, the last step is ticked and Start comes up
   * at the bottom of the same card. Resolves on Start, having faded the overlay out —
   * and that click is the gesture the browser wants before anything may make a sound.
   */
  async welcome() {
    // `loadModel` hides the overlay just before this; back on at once, since the cube
    // still has its last moves to make and the room must not show through meanwhile.
    el.classList.remove('hidden');
    reach(3);
    loadingCube.setProgress(1);
    await loadingCube.restedAfterSolve(CUBE_REST_MS);
    reach(steps.length);
    title.textContent = 'Room ready';
    clearInterval(netTimer);
    showNet();
    welcomeGo.hidden = false;
    welcomeGo.classList.add('opening');
    el.classList.add('waiting');
    requestAnimationFrame(() => requestAnimationFrame(() => welcomeGo.classList.remove('opening')));
    // No button: a click anywhere goes on — bar a drag on the cube — or Enter / Space,
    // so there is still a way in from the keyboard.
    return new Promise((resolve) => {
      const go = () => {
        el.removeEventListener('click', onDown);
        window.removeEventListener('keydown', onKey);
        el.classList.remove('waiting');
        playStartup();
        ui.hide();
        // Stopped once the overlay has faded, so the cube does not blank mid-fade.
        setTimeout(() => loadingCube.stop(), 450);
        resolve();
      };
      const onDown = (event) => { if (event.target !== cube) go(); };
      const onKey = (event) => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); go(); }
      };
      // `click`, not `pointerdown`: a touch going down is no gesture a browser lets a
      // sound start from, and the chime has to play from this one.
      el.addEventListener('click', onDown);
      window.addEventListener('keydown', onKey);
    });
  },
  /**
   * Turns the overlay into a "click anywhere to begin" — see-through, so the room shows
   * behind it — and resolves on the first click, having hidden itself.
   */
  begin() {
    const message = TOUCH ? 'Tap anywhere to begin' : 'Click anywhere to begin';
    // Out of the card, which `.begin` hides, and a card of its own now.
    el.append(text);
    text.classList.add('surface');
    text.classList.remove('grown');
    el.classList.add('begin');
    el.classList.remove('hidden');
    // The pill arrives as a droplet (see `droplet.js`): a point in the middle of the
    // screen that swells into a circle — a circle only, the pill's own height across.
    // The line is then typed into it (see `typingPrompt.js`), widening it as it goes,
    // and once the line is in the pill swells to its resting size and the overlay marks
    // itself `ready`, starting the sheen across the pill. A click is taken at any point,
    // though — during the droplet or mid-sentence too — and skips whatever is left:
    // nobody should have to watch the line finish to be let in. The overlay covers the
    // room until then, so the camera cannot be dragged either.
    let prompt = null;
    let skipped = false;
    text.textContent = '\u00a0';
    const height = text.offsetHeight;
    text.textContent = '';
    // Held at the disc's size while empty: released, the pill would dip to its empty
    // height and no width for the beat before the first letter lands.
    text.style.minWidth = `${height}px`;
    text.style.minHeight = `${height}px`;
    dropIn(text, { width: height, height, origin: 'center', overshoot: false }).then(() => {
      if (skipped) return;
      prompt = typePrompt(text, message);
      prompt.done.then(() => {
        if (skipped) return;
        text.style.minWidth = '';
        text.style.minHeight = '';
        text.classList.add('grown');
        text.addEventListener('transitionend', () => {
          if (!skipped) el.classList.add('ready');
        }, { once: true });
      });
    });
    // `body.begin`, set by main.js at startup, is what hides the resume's own chrome; the
    // click is what lifts it.
    return new Promise((resolve) => {
      const onDown = () => {
        el.removeEventListener('pointerdown', onDown);
        // Cut short: the line stops where it is, its keys with it.
        skipped = true;
        prompt?.cancel();
        jiggle(text);
        el.classList.remove('ready');
        document.body.classList.remove('begin');
        ui.hide();
        resolve();
      };
      el.addEventListener('pointerdown', onDown);
    });
  },
  /**
   * Puts the message up in the card in place of its loading or Start — or of the
   * see-through "tap to begin" — so a failure after any of them is read, not lost.
   */
  error(message) {
    clearInterval(netTimer);
    loadingCube.stop();
    el.classList.remove('hidden', 'begin', 'ready', 'waiting');
    el.classList.add('error');
    title.after(text);
    text.classList.remove('surface', 'grown');
    text.style.minWidth = '';
    text.style.minHeight = '';
    text.textContent = message;
  },
};
