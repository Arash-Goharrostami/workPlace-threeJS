/**
 * `CanvasRenderingContext2D.roundRect` arrived in Safari 16 and Chrome 99. The screens
 * and the Notes window draw with it, and on an iPhone still on iOS 15 or an older
 * Android browser the missing method threw while the room was being built and left
 * the page black. This puts a plain path-based version in its place where it is absent.
 * Imported first in `main.js`, before anything draws.
 */
if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function roundRect(x, y, w, h, radii = 0) {
    let r = Array.isArray(radii) ? radii[0] ?? 0 : radii;
    if (typeof r === 'object') r = r.x ?? 0;
    r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
    this.moveTo(x + r, y);
    this.lineTo(x + w - r, y);
    this.arcTo(x + w, y, x + w, y + r, r);
    this.lineTo(x + w, y + h - r);
    this.arcTo(x + w, y + h, x + w - r, y + h, r);
    this.lineTo(x + r, y + h);
    this.arcTo(x, y + h, x, y + h - r, r);
    this.lineTo(x, y + r);
    this.arcTo(x, y, x + r, y, r);
    this.closePath();
  };
}

/**
 * The most pixels iOS Safari will back a single canvas with (4096², whatever the shape).
 * Past it the canvas is not refused — it simply stays blank, and on some versions
 * `getContext` returns null — which left the paper tablet's page and the longer pages
 * on the displays empty on an iPhone.
 */
export const MAX_CANVAS_PIXELS = 16777216;

/**
 * A canvas `width` × `height`, or as near to it as iOS will draw: shrunk uniformly
 * until it is under `MAX_CANVAS_PIXELS`. Returns `{ canvas, scale }`, `scale` being
 * what it was shrunk by (1 if it fitted), so the caller can draw at that scale.
 */
export function makeCanvas(width, height) {
  const scale = Math.min(1, Math.sqrt(MAX_CANVAS_PIXELS / Math.max(1, width * height)));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(width * scale));
  canvas.height = Math.max(1, Math.floor(height * scale));
  return { canvas, scale };
}

/**
 * Lets go of a canvas's pixels now. iOS only frees a canvas's backing store when the
 * canvas is collected, and counts it against the tab's canvas memory until then — so a
 * theme switch that drew every screen afresh had the old and the new copies held at
 * once, and went past the limit. Sizing it to 0 frees the store at once. Only for a
 * canvas nothing will draw from again.
 */
export function releaseCanvas(canvas) {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
}
