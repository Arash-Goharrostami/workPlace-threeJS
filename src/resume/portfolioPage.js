import { PROFILE, CV } from './content.js';
import { FONT, wrap } from './screen.js';
import { forLook } from '../screenLook.js';

/**
 * The whole CV on one sheet of A4, drawn to a canvas — the page the paper tablet on the
 * desk shows (`src/paperTablet.js`).
 *
 * Everything on it is read out of `CV` in `content.js` — the text of `public/cv.pdf`,
 * the file the download hands out — not out of the sections the screens are built
 * from: the CV is a short document of its own, and the screens keep their longer copy.
 *
 * It is a page, not a screen: black ink on off-white, set in the room's own face. The
 * canvas is portrait A4 at 150 dpi, which is enough to read from the tablet's distance
 * without paying for a 4K map on a 20 cm prop.
 *
 * And it is *one* page: the sheet is laid out, measured against the footer and, if
 * it runs past, laid out again with the type a step smaller, down to `MIN_SCALE`.
 */

/** A4 at 150 dpi. */
export const PAGE_W = 1240;
export const PAGE_H = 1754;

// The sheet's paper and ink, toned in the Paralives look (`forLook()`).
const { PAPER, INK, INK_DIM, RULE } = forLook({
  PAPER: '#f2efe8',
  INK: '#1b1b1f',
  INK_DIM: '#45494f',
  RULE: '#c9c6bf',
});

/** How far the type may shrink before the page is called full, and by what steps. */
const MIN_SCALE = 0.8;
const SCALE_STEP = 0.05;

/** Type sizes in canvas pixels at a given scale, and line height as a multiple. */
function sizes(scale) {
  return {
    name: 54 * scale,
    meta: 19 * scale,
    heading: 17 * scale,
    body: 19 * scale,
    small: 17 * scale,
    lead: 1.4,
  };
}

/** The pass being drawn: its type sizes. Set by `layout`. */
let T = sizes(1);

const MARGIN = 84;

/** Where the footer's rule sits; the body has to end above it. */
function footerTop() {
  return PAGE_H - MARGIN - T.small * 2 - T.body;
}

/** Canvas pixels per page unit; the sheet on the desk is drawn denser than the PDF. */
let DENSITY = 1;

/** Draws the sheet and returns the canvas, `density` times PAGE_W across. */
export function drawPortfolioPage(density = 1) {
  DENSITY = density;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(PAGE_W * density);
  canvas.height = Math.round(PAGE_H * density);
  const ctx = canvas.getContext('2d');

  // Lay it out until it fits, a step smaller each time. The last pass stays on the
  // canvas whether or not it fit — a crowded footer beats a missing one.
  for (let scale = 1; scale >= MIN_SCALE - 1e-9; scale -= SCALE_STEP) {
    if (layout(ctx, scale) <= footerTop()) break;
  }

  return canvas;
}

/** One complete drawing of the sheet at `scale`; returns where the body ends. */
function layout(ctx, scale) {
  T = sizes(scale);

  ctx.setTransform(DENSITY, 0, 0, DENSITY, 0, 0);
  ctx.textAlign = 'left';
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  const width = PAGE_W - MARGIN * 2;
  let y = MARGIN;

  y = header(ctx, MARGIN, y, width);
  y = summary(ctx, MARGIN, y, width);
  y = experience(ctx, MARGIN, y, width);
  y = projects(ctx, MARGIN, y, width);
  y = stack(ctx, MARGIN, y, width);
  y = education(ctx, MARGIN, y, width);
  footer(ctx, MARGIN, width);

  return y;
}

function header(ctx, x, y, width) {
  ctx.fillStyle = INK;
  ctx.font = `600 ${T.name}px ${FONT}`;
  ctx.textBaseline = 'top';
  ctx.fillText(PROFILE.name, x, y);
  y += T.name * 1.15;

  ctx.fillStyle = INK_DIM;
  y = paragraph(ctx, x, y, width, CV.headline, T.meta * 1.1);
  y += T.meta * 0.3;

  // Two lines rather than one: on one it runs past the page's right edge.
  ctx.font = `400 ${T.meta}px ${FONT}`;
  ctx.fillText(CV.contact.slice(0, 2).join('   ·   '), x, y);
  y += T.meta * T.lead;
  ctx.fillText(CV.contact.slice(2).join('   ·   '), x, y);
  y += T.meta * 1.6;

  return rule(ctx, x, y, width);
}

function summary(ctx, x, y, width) {
  y = heading(ctx, x, y, 'Summary');
  ctx.fillStyle = INK;
  y = paragraph(ctx, x, y, width, CV.summary, T.body);
  return y + T.body * 0.6;
}

function experience(ctx, x, y, width) {
  y = heading(ctx, x, y, 'Experience');

  for (const item of CV.experience) {
    ctx.fillStyle = INK;
    ctx.font = `600 ${T.body}px ${FONT}`;
    ctx.fillText(`${item.role}  |  ${item.org}`, x, y);

    ctx.fillStyle = INK_DIM;
    ctx.font = `400 ${T.small}px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(item.date, x + width, y + (T.body - T.small) / 2);
    ctx.textAlign = 'left';
    y += T.body * T.lead;

    ctx.font = `italic 400 ${T.small}px ${FONT}`;
    ctx.fillText(item.about, x, y);
    y += T.small * T.lead;

    ctx.fillStyle = INK;
    for (const point of item.points) y = bullet(ctx, x, y, width, point, T.body);
    y += T.body * 0.5;
  }
  return y + T.body * 0.2;
}

function projects(ctx, x, y, width) {
  y = heading(ctx, x, y, 'Projects');

  const indent = T.body * 1.2;
  for (const card of CV.projects) {
    ctx.fillStyle = INK;
    ctx.font = `400 ${T.body}px ${FONT}`;
    ctx.fillText('•', x + T.body * 0.2, y);

    // The title in bold, its description running on after it on the same line.
    ctx.font = `600 ${T.body}px ${FONT}`;
    const title = `${card.title}.  `;
    ctx.fillText(title, x + indent, y);
    const lead = ctx.measureText(title).width;

    ctx.font = `400 ${T.body}px ${FONT}`;
    const first = wrap(ctx, card.desc, width - indent - lead);
    ctx.fillText(first[0], x + indent + lead, y);
    y += T.body * T.lead;
    if (first.length > 1) {
      y = paragraph(ctx, x + indent, y, width - indent, first.slice(1).join(' '), T.body);
    }
  }
  return y + T.body * 0.6;
}

function stack(ctx, x, y, width) {
  y = heading(ctx, x, y, 'Skills');

  for (const group of CV.skills) {
    ctx.fillStyle = INK_DIM;
    ctx.font = `600 ${T.small}px ${FONT}`;
    const label = `${group.label}  `;
    ctx.fillText(label, x, y + (T.body - T.small) / 2);
    const indent = Math.max(ctx.measureText(label).width, 170);

    ctx.fillStyle = INK;
    y = paragraph(ctx, x + indent, y, width - indent, group.items, T.body);
  }
  return y + T.body * 0.6;
}

function education(ctx, x, y, width) {
  y = heading(ctx, x, y, 'Education & languages');
  ctx.fillStyle = INK;
  return paragraph(ctx, x, y, width, CV.education, T.body);
}

function footer(ctx, x, width) {
  const y = PAGE_H - MARGIN - T.small;
  rule(ctx, x, y - T.small, width);
  ctx.fillStyle = INK_DIM;
  ctx.font = `400 ${T.small}px ${FONT}`;
  ctx.fillText(`${PROFILE.name} — ${CV.headline.split(' | ')[0]}`, x, y);
  ctx.textAlign = 'right';
  ctx.fillText(CV.contact[0], x + width, y);
  ctx.textAlign = 'left';
}

/** A tracked-out small-caps section label with a rule under it. */
function heading(ctx, x, y, text) {
  ctx.fillStyle = INK_DIM;
  ctx.font = `600 ${T.heading}px ${FONT}`;
  ctx.fillText(text.toUpperCase().split('').join(' '), x, y);
  y += T.heading * 1.5;
  ctx.fillStyle = RULE;
  ctx.fillRect(x, y, PAGE_W - x * 2, 2);
  return y + T.heading * 0.9;
}

function rule(ctx, x, y, width) {
  ctx.fillStyle = RULE;
  ctx.fillRect(x, y, width, 2);
  return y + T.body;
}

function paragraph(ctx, x, y, width, text, size) {
  ctx.font = `400 ${size}px ${FONT}`;
  for (const line of wrap(ctx, text, width)) {
    ctx.fillText(line, x, y);
    y += size * T.lead;
  }
  return y;
}

function bullet(ctx, x, y, width, text, size) {
  const indent = size * 1.2;
  ctx.fillText('•', x + size * 0.2, y);
  return paragraph(ctx, x + indent, y, width - indent, text, size);
}
