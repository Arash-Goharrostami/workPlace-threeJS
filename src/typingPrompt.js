/**
 * Writes a line into an element as though it were being written this moment, to the
 * sound of a pencil — the letters set the rhythm and every one of them is a stroke, so
 * there are exactly as many scratches as characters.
 *
 * The strokes come from a pencil-on-paper recording (freesound community 29272, "pencil").
 * Eight scratches that stand alone in it are cut out, 180 ms each with a short fade in and
 * out, and laid end to end in 250 ms slots to make one sprite:
 *
 *     ffmpeg -i <original> -filter_complex "
 *       [0:a]atrim=0.317:0.497,asetpts=PTS-STARTPTS,afade=t=in:d=0.01,
 *            afade=t=out:st=0.14:d=0.04,apad=whole_dur=0.25[k0];
 *       … the same for 1.646, 2.561, 5.697, 6.791, 11.073, 12.639, 14.184 …
 *       [k0]…[k7]concat=n=8:v=0:a=1,loudnorm=I=-16[out]" \
 *       -map "[out]" -ac 1 -ar 48000 -b:a 96k -map_metadata -1 -id3v2_version 0 \
 *       -write_xing 1 public/audio/pencil.mp3
 *
 * 2 s and 25 KB against 1.5 MB. The original is in `tmp/originals/audio/`.
 *
 * Each character plays one slot, chosen at random and nudged a little in pitch and level,
 * so twenty-three letters do not sound like one sample on a loop.
 *
 * The prompt is shown before the first click, which is exactly when a browser may refuse
 * to make a sound: an AudioContext made now starts suspended unless the page has already
 * been touched. So the sound is attempted, not relied on — refused, the letters run on
 * the same timetable and the room is merely quieter.
 */

import { audioBytes } from './preload.js';

export const CLIP_URL = 'audio/pencil.mp3';

/** The sprite: `STROKES` scratches, one every `SLOT` seconds, each `STROKE_LENGTH` long. */
const STROKES = 8;
const SLOT = 0.25;
const STROKE_LENGTH = 0.18;

/** How loud a stroke is, 0–1, before the small per-stroke variation. Kept soft: it is a prompt, not someone writing beside you. */
const VOLUME = 0.45;

/**
 * Writing pace in ms: a letter every `BASE` give or take `JITTER`, a breath after a space.
 * Unhurried, a hand writing rather than typing; a click skips the rest (see `overlay.js`).
 */
const BASE = 150;
const JITTER = 50;
const SPACE_PAUSE = 120;

/** When each character of `message` lands, in ms from the start. */
function timetable(message) {
  const times = [];
  let t = 200;
  for (const ch of message) {
    times.push(t);
    t += BASE + (Math.random() * 2 - 1) * JITTER + (ch === ' ' ? SPACE_PAUSE : 0);
  }
  return times;
}

/**
 * Types `message` into `el`. Returns `{ done, cancel }`: `done` resolves when the last
 * letter is in; `cancel()` completes the line at once, for a click that arrives
 * mid-sentence.
 */
export function typePrompt(el, message) {
  const pencil = openPencil();

  el.textContent = '';

  const times = timetable(message);
  const startedAt = performance.now();
  let typed = 0;
  let frame = 0;
  let finished = null;
  const done = new Promise((resolve) => { finished = resolve; });

  const show = (n) => { el.textContent = message.slice(0, n); };

  const tick = () => {
    const t = performance.now() - startedAt;
    while (typed < message.length && t >= times[typed]) {
      typed += 1;
      pencil.stroke();
    }
    show(typed);
    if (typed < message.length) frame = requestAnimationFrame(tick);
    else finished();
  };

  frame = requestAnimationFrame(tick);

  return {
    done,
    cancel() {
      cancelAnimationFrame(frame);
      pencil.close();
      el.textContent = message;
      finished();
    },
  };
}

/**
 * The sprite, decoded and ready to write from. `stroke()` plays one scratch, or nothing if
 * the context is still suspended or the clip has not arrived; `close()` lets it all go.
 */
function openPencil() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return { stroke() {}, close() {} };
  const context = new Context();
  let buffer = null;
  audioBytes(CLIP_URL)
    .then((data) => context.decodeAudioData(data))
    .then((decoded) => { buffer = decoded; })
    .catch(() => {});
  // A page that has been touched lets the context run; one that has not leaves it
  // suspended, and `resume()` is a request the browser is free to ignore.
  if (context.state === 'suspended') context.resume().catch(() => {});

  return {
    stroke() {
      if (!buffer || context.state !== 'running') return;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = 1 + (Math.random() * 2 - 1) * 0.04;
      const gain = context.createGain();
      gain.gain.value = VOLUME * (0.8 + Math.random() * 0.2);
      // A gentle low-pass takes the hiss off the top; the scratch of the graphite stays.
      const soften = context.createBiquadFilter();
      soften.type = 'lowpass';
      soften.frequency.value = 7000;
      source.connect(soften).connect(gain).connect(context.destination);
      source.start(0, Math.floor(Math.random() * STROKES) * SLOT, STROKE_LENGTH);
    },
    close() {
      context.close().catch(() => {});
    },
  };
}
