#!/usr/bin/env node
/**
 * Lays out the car magazine's pages (see `src/magazine.js`) from the photos in
 * `tmp/magazine/` and writes them to `public/textures/magazine/`:
 *
 *     npm run magazine
 *
 * Three spreads, one American muscle car each. The left page is the photo, cropped to the page and run
 * to the edges, with the headline over it; the right page is the feature — a second shot of the same car (`feature`),
 * a few lines about it and a spec box. Text is SVG composited by sharp, so the layout
 * lives here and the scene only ever loads six small JPEGs.
 *
 * The photos are Wikimedia Commons files, kept in `tmp/` under their source names, and
 * each is credited on its own page as its licence asks:
 *   - 1969_Ford_Mustang_Boss_302_(24691812512).jpg and (24181498224).jpg — Jeremy from Sydney, CC BY 2.0
 *   - 1970_Dodge_Challenger_R-T_(17006729752).jpg and (16800739947).jpg — Jeremy from Sydney, CC BY 2.0
 *   - 1969_Chevrolet_Camaro_RS_302_Z28,_white,_rear,_Golden_Super_Cruise_2026-07-04.jpg and
 *     …_white,_front_right_side,_… — Xnatedawgx, CC BY-SA 4.0
 * Each pair is one car, shot by one photographer minutes apart.
 * Each was downsampled to 2400 px wide on arrival.
 */
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';

const SRC = 'tmp/magazine';
const OUT = 'public/textures/magazine';

/** A page, in pixels — the open book's page is 19.7 × 27.2 units, so about 0.72:1. */
const W = 768;
const H = 1064;
const QUALITY = 80;

const MASTHEAD = 'AUTO REVUE';

const CARS = [
  {
    file: '1969_Ford_Mustang_Boss_302_(24691812512).jpg',
    credit: 'Photo: Jeremy from Sydney / Wikimedia Commons, CC BY 2.0 (cropped)',
    // The right page's photo: the same car from another side.
    feature: { file: '1969_Ford_Mustang_Boss_302_(24181498224).jpg', credit: 'Photo: Jeremy from Sydney / Wikimedia Commons, CC BY 2.0 (cropped)' },
    // Where the portrait crop for the left page is centred, as a fraction of the width.
    focus: 0.55,
    accent: '#e0521b',
    kicker: 'TRANS-AM',
    make: 'Ford',
    model: 'Mustang Boss 302',
    tagline: 'Built for the track, sold for the street.',
    body: [
      'Ford built the Boss 302 to homologate its Trans-Am racer:',
      'a high-revving small block with big-port heads, a front',
      'spoiler, side stripes and a rev limiter it badly needed.',
      'Fewer than 1,700 left the line in its first year.',
    ],
    specs: [
      ['Engine', '302 cu in (5.0 L) V8'],
      ['Power', '290 hp'],
      ['Gearbox', '4-speed manual'],
      ['Built in 1969', '1,628'],
    ],
    issue: 'ISSUE 01',
  },
  {
    file: '1970_Dodge_Challenger_R-T_(16800739947).jpg',
    credit: 'Photo: Jeremy from Sydney / Wikimedia Commons, CC BY 2.0 (cropped)',
    feature: { file: '1970_Dodge_Challenger_R-T_(17006729752).jpg', credit: 'Photo: Jeremy from Sydney / Wikimedia Commons, CC BY 2.0 (cropped)' },
    focus: 0.4,
    accent: '#5a8f00',
    kicker: 'BIG BLOCK',
    make: 'Dodge',
    model: 'Challenger R/T',
    tagline: 'Late to the party, loudest in the room.',
    body: [
      'Dodge joined the pony-car fight in 1970, a year after',
      'everyone else, with a longer, wider car built to swallow',
      'every big block Chrysler made, up to the 426 Hemi. The R/T',
      'started at a 383 Magnum and only got angrier from there.',
    ],
    specs: [
      ['Engine', '383 cu in (6.3 L) V8'],
      ['Power', '335 hp'],
      ['Options', '440 Magnum, 426 Hemi'],
      ['Model year', '1970'],
    ],
    issue: 'ISSUE 01',
  },
  {
    file: '1969_Chevrolet_Camaro_RS_302_Z28,_white,_front_right_side,_Golden_Super_Cruise_2026-07-04.jpg',
    credit: 'Photo: Xnatedawgx / Wikimedia Commons, CC BY-SA 4.0 (cropped)',
    feature: { file: '1969_Chevrolet_Camaro_RS_302_Z28,_white,_rear,_Golden_Super_Cruise_2026-07-04.jpg', credit: 'Photo: Xnatedawgx / Wikimedia Commons, CC BY-SA 4.0 (cropped)' },
    focus: 0.6,
    accent: '#c8102e',
    kicker: 'TRANS-AM',
    make: 'Chevrolet',
    model: 'Camaro Z/28',
    tagline: 'This is the view its rivals got.',
    body: [
      'Chevrolet sold the Z/28 with almost no fanfare: a 302 built',
      'for the Trans-Am series, a four-speed, quick steering and',
      'those stripes. Mark Donohue drove one to back-to-back',
      'titles, and 1969 sales passed 20,000.',
    ],
    specs: [
      ['Engine', '302 cu in (4.9 L) V8'],
      ['Power', '290 hp'],
      ['Gearbox', '4-speed manual'],
      ['Built in 1969', '20,302'],
    ],
    issue: 'ISSUE 01',
  },
];

const SANS = "'Helvetica Neue', Helvetica, Arial, sans-serif";
const SERIF = "Georgia, 'Times New Roman', serif";

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The left page: the photo cropped to the page, darkened at the foot under the headline. */
async function leftPage(car, n) {
  const src = sharp(`${SRC}/${car.file}`);
  const { width, height } = await src.metadata();
  const cropW = Math.round(height * (W / H));
  const left = Math.max(0, Math.min(width - cropW, Math.round(width * car.focus - cropW / 2)));
  const photo = await src.extract({ left, top: 0, width: cropW, height }).resize(W, H).toBuffer();

  const svg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="foot" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#000" stop-opacity="0"/>
        <stop offset="1" stop-color="#000" stop-opacity="0.85"/>
      </linearGradient>
      <linearGradient id="head" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#000" stop-opacity="0.55"/>
        <stop offset="1" stop-color="#000" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <rect width="${W}" height="170" fill="url(#head)"/>
    <text x="48" y="92" font-family="${SANS}" font-weight="900" font-size="64" letter-spacing="6" fill="#fff">${MASTHEAD}</text>
    <text x="50" y="128" font-family="${SANS}" font-size="20" letter-spacing="3" fill="#fff">${car.issue}</text>
    <rect y="${H - 420}" width="${W}" height="420" fill="url(#foot)"/>
    <rect x="48" y="${H - 300}" width="${car.kicker.length * 17 + 28}" height="40" fill="${car.accent}"/>
    <text x="62" y="${H - 272}" font-family="${SANS}" font-weight="700" font-size="22" letter-spacing="3" fill="#fff">${car.kicker}</text>
    <text x="46" y="${H - 190}" font-family="${SERIF}" font-weight="700" font-size="84" fill="#fff">${esc(car.make)}</text>
    <text x="48" y="${H - 128}" font-family="${SANS}" font-weight="300" font-size="44" fill="#fff">${esc(car.model)}</text>
    <text x="48" y="${H - 34}" font-family="${SANS}" font-size="14" fill="#fff" fill-opacity="0.7">${esc(car.credit)}</text>
    <text x="${W - 48}" y="${H - 34}" text-anchor="end" font-family="${SANS}" font-size="16" fill="#fff" fill-opacity="0.8">${n * 2}</text>
  </svg>`;

  return sharp(photo).composite([{ input: Buffer.from(svg) }]).jpeg({ quality: QUALITY, mozjpeg: true }).toBuffer();
}

/** The right page: the feature photo, a short piece about it and the spec box. */
async function rightPage(car, n) {
  const PAD = 56;
  const photoW = W - PAD * 2;
  const photoH = Math.round(photoW / 1.75);
  const photoTop = 180;
  const photo = await sharp(`${SRC}/${car.feature.file}`).resize(photoW, photoH, { fit: 'cover' }).toBuffer();

  const bodyTop = photoTop + photoH + 88;
  const specTop = bodyTop + car.body.length * 34 + 28;
  const specRow = 46;

  const svg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    <rect width="${W}" height="${H}" fill="#f7f4ee"/>
    <text x="${PAD}" y="70" font-family="${SANS}" font-weight="700" font-size="18" letter-spacing="4" fill="${car.accent}">${car.kicker}</text>
    <text x="${W - PAD}" y="70" text-anchor="end" font-family="${SANS}" font-size="16" letter-spacing="3" fill="#888">${MASTHEAD}</text>
    <line x1="${PAD}" y1="88" x2="${W - PAD}" y2="88" stroke="#222" stroke-width="2"/>
    <text x="${PAD}" y="150" font-family="${SERIF}" font-style="italic" font-size="38" fill="#111">${esc(car.tagline)}</text>
    <text x="${PAD}" y="${photoTop + photoH + 24}" font-family="${SANS}" font-size="12" fill="#999">${esc(car.feature.credit)}</text>
    <text x="${PAD}" y="${photoTop + photoH + 64}" font-family="${SANS}" font-weight="700" font-size="26" fill="#111">${esc(car.make)} ${esc(car.model)}</text>
    ${car.body.map((line, i) => `<text x="${PAD}" y="${bodyTop + i * 34}" font-family="${SERIF}" font-size="21" fill="#333">${esc(line)}</text>`).join('\n    ')}
    <rect x="${PAD}" y="${specTop}" width="${W - PAD * 2}" height="${specRow * car.specs.length + 24}" fill="#111"/>
    <rect x="${PAD}" y="${specTop}" width="8" height="${specRow * car.specs.length + 24}" fill="${car.accent}"/>
    ${car.specs.map(([k, v], i) => `
    <text x="${PAD + 32}" y="${specTop + 44 + i * specRow}" font-family="${SANS}" font-size="18" letter-spacing="2" fill="#aaa">${esc(k.toUpperCase())}</text>
    <text x="${W - PAD - 28}" y="${specTop + 44 + i * specRow}" text-anchor="end" font-family="${SANS}" font-weight="700" font-size="24" fill="#fff">${esc(v)}</text>`).join('')}
    <text x="${W - PAD}" y="${H - 18}" text-anchor="end" font-family="${SANS}" font-size="16" fill="#888">${n * 2 + 1}</text>
  </svg>`;

  return sharp(Buffer.from(svg))
    .composite([{ input: photo, left: PAD, top: photoTop }])
    .jpeg({ quality: QUALITY, mozjpeg: true })
    .toBuffer();
}

await mkdir(OUT, { recursive: true });
for (const [i, car] of CARS.entries()) {
  const n = i + 1;
  for (const [side, make] of [['left', leftPage], ['right', rightPage]]) {
    const path = `${OUT}/spread${n}-${side}.jpg`;
    const buf = await make(car, n);
    await sharp(buf).toFile(path);
    console.log(`${path}  ${(buf.length / 1024).toFixed(0)} KB`);
  }
}
