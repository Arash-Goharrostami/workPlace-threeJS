import { onObjectClick } from './canvasClick.js';

/**
 * Click one of `objects` and it plays `url` — a sound and nothing else. Clicked again
 * before the sound has ended, it starts over rather than piling a second copy on top.
 *
 * Like the other props with a click of their own, it listens on the canvas itself and
 * casts against its objects alone.
 */

const spread = (limit) => (Math.random() * 2 - 1) * limit;

export function setupClickSound({ camera, canvas, objects, url, volume = 0.3, pitchSpread = 0 }) {
  const targets = objects.filter(Boolean);
  if (!targets.length) return;

  let context = null;
  let master = null;
  let clip = null;
  let playing = null;
  const play = async () => {
    if (!context) {
      context = new (window.AudioContext || window.webkitAudioContext)();
      master = context.createGain();
      master.gain.value = volume;
      master.connect(context.destination);
      clip = fetch(url)
        .then((response) => response.arrayBuffer())
        .then((data) => context.decodeAudioData(data));
    }
    if (context.state === 'suspended') context.resume().catch(() => {});
    const buffer = await clip;
    playing?.stop();
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = 1 + spread(pitchSpread);
    source.connect(master);
    source.start();
    playing = source;
    source.onended = () => {
      source.disconnect();
      if (playing === source) playing = null;
    };
  };

  onObjectClick(canvas, camera, targets, () => {
    play().catch((error) => console.warn(`[click sound] ${url} failed`, error));
  });
}
