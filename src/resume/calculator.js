import { FONT } from './screen.js';

/**
 * The Calculator floating in Slide Over on the iPad's pad: a black window with iOS's
 * keypad, drawn into the pad's canvas by `blit()` in `screen.js` and pressed through
 * `screens.click()`. Operations chain left to right, as the basic iOS keypad's do:
 * `2 + 3 × 4 =` is 20.
 */

const KEYS = [
  ['AC', '±', '%', '÷'],
  ['7', '8', '9', '×'],
  ['4', '5', '6', '−'],
  ['1', '2', '3', '+'],
  ['0', '.', '='],
];
const OPS = new Set(['÷', '×', '−', '+', '=']);
const FN = new Set(['AC', '±', '%']);
/** Significant digits the display holds, as on the phone. */
const DIGITS = 9;

const apply = (a, op, b) =>
  op === '+' ? a + b : op === '−' ? a - b : op === '×' ? a * b : op === '÷' ? a / b : b;

/** A number as the display writes it: 9 significant digits, exponent when it must. */
function format(n) {
  if (!Number.isFinite(n)) return 'Error';
  const r = Number(n.toPrecision(DIGITS));
  const abs = Math.abs(r);
  if (abs >= 10 ** DIGITS || (abs && abs < 1e-8)) return r.toExponential(4).replace('+', '');
  return String(r);
}

/** `1234567.5` → `1,234,567.5`, for the display only. */
function group(text) {
  if (text === 'Error' || text.includes('e')) return text;
  const [int, frac] = text.split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return frac === undefined ? grouped : `${grouped}.${frac}`;
}

export function createCalculator() {
  let cur = '0'; // what the display shows, unformatted
  let acc = null; // the left operand
  let op = null; // the pending operator
  let entering = false; // whether `cur` is being typed
  let repeat = null; // the last `op arg`, for `=` pressed again

  function reset() {
    cur = '0';
    acc = op = repeat = null;
    entering = false;
  }

  function result(n) {
    cur = format(n);
    if (cur === 'Error') acc = op = repeat = null;
    else acc = n;
  }

  const calc = {
    display: () => group(cur),

    /** The label the clear key shows: `C` clears what is being typed, `AC` everything. */
    clearLabel: () => (entering && cur !== '0' ? 'C' : 'AC'),

    press(key) {
      if (cur === 'Error' && key !== 'AC') reset();
      if (/^\d$/.test(key)) {
        if (!entering) [cur, entering] = ['0', true];
        if (cur.replace(/[-.]/g, '').length >= DIGITS) return;
        cur = cur === '0' ? key : cur === '-0' ? `-${key}` : cur + key;
      } else if (key === '.') {
        if (!entering) [cur, entering] = ['0', true];
        if (!cur.includes('.')) cur += '.';
      } else if (key === 'AC') {
        if (calc.clearLabel() === 'C') cur = '0';
        else reset();
      } else if (key === '±') {
        cur = cur.startsWith('-') ? cur.slice(1) : `-${cur}`;
      } else if (key === '%') {
        cur = format(Number(cur) / 100);
      } else if (key === '=') {
        if (op) {
          const arg = Number(cur);
          repeat = { op, arg };
          result(apply(acc, op, arg));
          op = null;
        } else if (repeat) result(apply(Number(cur), repeat.op, repeat.arg));
        entering = false;
      } else if (OPS.has(key)) {
        if (op && entering) result(apply(acc, op, Number(cur)));
        else if (!op) acc = Number(cur);
        if (cur !== 'Error') op = key;
        repeat = null;
        entering = false;
      }
    },

    /** The window's size and its keys' circles, for a window `w` wide at (x, y). */
    layout(x, y, w) {
      const pad = w * 0.06;
      const gap = w * 0.035;
      const d = (w - pad * 2 - gap * 3) / 4;
      const screen = d * 1.7;
      const h = pad * 1.4 + screen + KEYS.length * d + (KEYS.length - 1) * gap + pad;
      const keys = [];
      KEYS.forEach((row, r) => {
        let col = 0;
        for (const key of row) {
          const span = key === '0' ? 2 : 1;
          keys.push({
            key,
            x: x + pad + col * (d + gap),
            y: y + pad * 1.4 + screen + r * (d + gap),
            w: d * span + gap * (span - 1),
            d,
          });
          col += span;
        }
      });
      return { x, y, w, h, pad, screen, keys };
    },

    /** The key under canvas pixel (px, py), or null. */
    keyAt(px, py, box) {
      const hit = box.keys.find((k) => px >= k.x && px <= k.x + k.w && py >= k.y && py <= k.y + k.d);
      return hit?.key ?? null;
    },

    draw(ctx, box) {
      const { x, y, w, h, pad, screen, keys } = box;
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.3)';
      ctx.shadowBlur = w * 0.08;
      ctx.shadowOffsetY = w * 0.02;
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, w * 0.11);
      ctx.fill();
      ctx.restore();

      ctx.save();
      // Slide Over's grabber.
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.beginPath();
      ctx.roundRect(x + w * 0.4, y + pad * 0.45, w * 0.2, pad * 0.18, pad * 0.09);
      ctx.fill();

      // The result, right-aligned, shrunk until it fits.
      const text = calc.display();
      let size = screen * 0.62;
      ctx.font = `300 ${size}px ${FONT}`;
      const room = w - pad * 2.4;
      const wide = ctx.measureText(text).width;
      if (wide > room) {
        size *= room / wide;
        ctx.font = `300 ${size}px ${FONT}`;
      }
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(text, x + w - pad * 1.2, y + pad * 1.4 + screen * 0.92);

      const lit = !entering && op;
      ctx.textBaseline = 'middle';
      for (const k of keys) {
        const isOp = OPS.has(k.key);
        const on = isOp && k.key === lit;
        ctx.fillStyle = on ? '#ffffff' : isOp ? '#ff9f0a' : FN.has(k.key) ? '#a5a5a5' : '#333333';
        ctx.beginPath();
        ctx.roundRect(k.x, k.y, k.w, k.d, k.d / 2);
        ctx.fill();

        const label = k.key === 'AC' ? calc.clearLabel() : k.key === '±' ? '+/−' : k.key;
        const big = isOp || /^[\d.]$/.test(k.key);
        ctx.font = `${isOp ? 400 : 500} ${k.d * (big ? 0.42 : 0.32)}px ${FONT}`;
        ctx.fillStyle = on ? '#ff9f0a' : FN.has(k.key) ? '#000000' : '#ffffff';
        // The wide `0` keeps its digit over the first circle, as on the phone.
        const cx = k.key === '0' ? k.x + k.d / 2 : k.x + k.w / 2;
        ctx.textAlign = 'center';
        ctx.fillText(label, cx, k.y + k.d * 0.53);
      }
      ctx.restore();
    },
  };
  return calc;
}
