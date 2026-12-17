/**
 * The Paralives look's press sound for the page's own buttons (the dock, the menu, the
 * back button — `resume/index.js` plays it beside their wobble): a soft, short "pop",
 * made on the spot with Web Audio — a sine blip whose pitch drops as it fades — so there
 * is no file to fetch. Very quiet; the dock's mute is the printer's alone and leaves it be.
 */

/** The pop: its pitch at the start and the end (Hz), how long it lasts (s), how loud. */
const POP = { from: 880, to: 420, seconds: 0.09, volume: 0.06 };

let context = null;

export function uiPop() {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  context ??= new AudioContext();
  if (context.state === 'suspended') context.resume().catch(() => {});
  const now = context.currentTime;
  const tone = context.createOscillator();
  const level = context.createGain();
  tone.type = 'sine';
  tone.frequency.setValueAtTime(POP.from, now);
  tone.frequency.exponentialRampToValueAtTime(POP.to, now + POP.seconds);
  level.gain.setValueAtTime(0.0001, now);
  level.gain.exponentialRampToValueAtTime(POP.volume, now + 0.008);
  level.gain.exponentialRampToValueAtTime(0.0001, now + POP.seconds);
  tone.connect(level).connect(context.destination);
  tone.start(now);
  tone.stop(now + POP.seconds + 0.02);
  tone.onended = () => {
    tone.disconnect();
    level.disconnect();
  };
}
