# Paralives theme: style notes

The style bible for the restyle tracked in `docs/paralivesTheme.md` (step 1a). It says
in words what the look is, so later steps don't have to re-research it. The exact
colours come in 1b and the material recipes in 1c. Both build on this file.

The look is **inspired by** Paralives. Nothing from the game goes into the repo: no
screenshots, textures, fonts, logos or icons.

## Sources

- [Wikipedia: Paralives](https://en.wikipedia.org/wiki/Paralives). An indie life sim by Paralives Studio (Montréal). Early Access on Steam since 25 May 2026, after a delay from December 2025.
- [Paralives news: "Explaining our Art Direction"](https://www.paralives.com/news/explaining-our-art-direction), with the [Patreon post](https://www.patreon.com/posts/61766929) it links to. The studio splits the style in two: characters get a hand-drawn, painterly look with outlines, and environments get **no outlines**, partly for performance and partly to contrast with the characters. The surfaces read as painted rather than photographic, wood especially.
- [Sims Community: "Why Paralives already feels like a cozy escape"](https://simscommunity.info/2026/05/22/why-paralives-already-feels-like-a-cozy-escape/). The coziness comes from warm, soft lighting, wood, small rooms full of lived-in clutter, and a late-night desk glowing in the dark.
- [Gematsu: launch date and delay](https://www.gematsu.com/2025/06/paralives-launches-in-early-access-on-december-8). Dates only.

**What matters for this project:** WorkPlace has no characters. It is all environment, so the whole room follows the environment rule: **no outlines at all**. That is the biggest break from the sketch theme.

## The look in one paragraph

A small, warm, lived-in room seen as a softly painted miniature. Light comes in like a
late afternoon, warm and diffuse, and bounces around so that no corner goes dark.
Surfaces are smooth, matte and gently graded. They read as painted wood, felt and
plastic, not as scanned photographs. Shapes look slightly soft at the edges, with
nothing razor-sharp, and there are no drawn lines anywhere. The colours are warm
pastels and honey woods, with a few saturated accents on the props. The UI matches:
rounded, friendly, cream-coloured cards that pop gently when touched.

## Light

- **Time of day:** late afternoon in light mode, evening in dark mode (see Dark mode below).
- **Key light:** warm, a little golden (around 4000–4500 K), from the window side, at a medium angle so shapes are modelled without hard contrast.
- **Fill:** a sky-tinted hemisphere fill that is cool-ish above and warm below, from light bouncing off the floor and desk. The fill is strong: shadow sides sit at 55–70 % of the lit side, never near black.
- **Shadows:** soft-edged, low-contrast and tinted (warm brown or violet-grey, never neutral black). Contact shadows under objects are the strongest part, since they keep objects grounded. Cast shadows across the room stay faint.
- **Ambient occlusion:** gentle and broad, to darken corners and crevices like paint pooling, not a crisp SSAO halo.
- **Highlights:** broad and soft. Even metal gets a wide, creamy sheen rather than a pinpoint reflection.
- **Tone mapping and grade** (2c, `src/renderLook.js`): three's Neutral tone mapping, which keeps pastels' hues true where ACES turns sage olive and cream grey. On top of it, inside the same tone-mapping step, a grade adds saturation × 1.06 and a small warm lift in the darks, fading out by mid-grey. It costs no extra pass.
- **Soft shadow edges** (2c): the PCF filter with a wider `shadow.radius`: 4 texels on the high tier, 3 on mid and 2 on low.
- **No bloom:** it would need a full-screen pass that phones pay for every frame, and glow already comes from the material. It can be revisited in 8b if the evening screens need it.

## Colour

> **Cooled (2026-10-27).** The warm, yellow palette below pulled the whole room orange.
> The palette in `src/palette.js` is now the same set of roles, cooled: misty whites for
> cream, a mid blue-grey wall (`wall`), greyed oak for honey, slate navy for cocoa,
> pastels toward blue, the lights white (day, the faintest warmth) and blue (night).
> Every object's colour is also multiplied per theme (`THEME_TINT`): a touch warm by day,
> darker and bluer at night. The grade is neutral. Where this section and the Palette
> table say warm, read cool.


- **Base:** warm creams and off-whites (walls, paper, UI cards), not pure white.
- **Wood:** honey, oak and soft walnut, the main warm note of the room.
- **Main pastels:** soft blue, dusty blue, terracotta or peach, butter yellow, soft lavender. Desaturated, but clearly coloured, not grey.
- **Accents:** a few saturated props (a book spine, a figurine, the guitar) to give the eye places to land.
- **Darks:** deep warm browns or plum-greys. The darkest value in the scene is a coloured dark, not black.
- **Never:** pure black, neon, cold blue-greys, flat mid-grey surfaces, high-contrast black and white.

## Shape and material

- **Edges:** soft. Where geometry is sharp, shading should roll it off, for example a slight bevel feel from a normal or rim term. No ink lines, not even faint coloured ones (see open question 1).
- **Shading:** smooth gradients across a surface, a little "painted" variation in colour (warmer in the light, cooler in the shade), and a soft rim light on silhouettes so objects part from the background without outlines.
- **Texture:** low frequency only. Wood shows broad, painted grain, fabric a soft weave and the floor its boards or tiles. No fine photographic noise.
- **Materials:**
  - **Wood:** warm, matte, with a slight sheen and painted grain.
  - **Metal:** pastel-tinted (champagne, soft silver, rose), satin rather than mirror.
  - **Plastic and rubber:** matte and colourful.
  - **Fabric and felt:** matte, slightly lighter at grazing angles.
  - **Glass:** a tinted, slightly opaque pane with one soft highlight. You don't see through it to detail.
  - **Screens:** glowing, slightly soft and warm, never pure white.

## How much detail survives

The sketch rule stands: **keep identity, drop noise**. Logos, ports, the Mac Pro
lattice, the chess battlements and the guitar's soundhole stay. Screws, tiny bevels and
fine mesh go. Where a detail is too fine for geometry, paint it in the colour map. With
no outlines it has to read through colour and shading alone, so give it a value contrast.

## UI language

- **Font:** a rounded, friendly sans with generous counters and medium weight (for example Nunito, Quicksand or Fredoka; all SIL OFL, self-hosted). Caveat's handwriting goes, along with the stroke hack it needed.
- **Cards and panels:** cream or warm-white backgrounds, 16–24 px corner radii, no hard border, a soft coloured drop shadow (blurred, offset downwards, in a warm brown at low opacity).
- **Buttons:** pills. The primary button is filled with an accent (blue or terracotta) with light text. Secondary buttons are cream with accent text. Icon buttons are circles.
- **States:**
  - **Hover:** lifts the button 1–2 px and deepens its shadow.
  - **Press:** squashes it slightly (scale about 0.96) and flattens the shadow.
  - **Focus:** a soft accent ring.
  - **Disabled:** a desaturated wash.
- **Motion:** bouncy but quick. A spring-like ease-out with a small overshoot over 150–250 ms, panels that pop in from about 0.95 scale, and nothing that drags.
- **Motion as built** (Phase 11):
  - **Hover:** a readable prop under the pointer glows softly butter-warm (`hoverGlow.js`) instead of being outlined.
  - **Camera flights:** they run about 2 % past their mark and settle back (`SETTLE` in `resume/flight.js`).
  - **Springs:** the menu sheet springs up, dialogs and a lit chord pop, and blocks lift a pixel on hover (`paralivesUi.css`, only without reduced motion).
  - **Sound:** dock, menu and back presses give a soft synthesized pop (`uiSound.js`), silent when muted.
- **Icons:** simple, rounded line or duotone icons with round caps, drawn new in-house. The current `public/icons/` set gets redrawn in 9h.
- **The sticker text (`--sticker`):** text set straight on the room keeps a soft cream halo, but loses the hard paper edge.
- **How it's built** (Phase 9): `src/paralivesUi.css` is laid over the sketch chrome in
  `index.html`, with every rule scoped to `html[data-look="paralives"]` (set by `look.js`),
  so the sketch look is untouched. Its tokens map the page's own variables onto the
  palette (`--bg` → paper, `--card` → card, `--accent` → blue, `--pen` → the blue fill of
  Start and the strong buttons). Shadows use `--p-<name>-rgb` triplets rather than
  `color-mix()`, for older Safari. Nunito (`public/fonts/nunito.woff2`, OFL) replaces
  Caveat at sans sizes, and the icons are the same SVGs at stroke-width 2.

## Dark mode: a cozy evening

- Not a black night. The room sits in a deep, warm dusk (plum, navy-violet), with the window a soft indigo sky.
- The light comes from the room's own lamps: the ScreenBar's warm pool on the desk, the wall lamp's glow and the screens. Each has a warm, wide falloff.
- Shadows lean violet. Lit areas lean amber. That warm–cool split is what makes it feel cozy.
- The UI follows: deep plum-brown cards, cream text and the same accents a step brighter.
- **What lights it** (Phase 8):
  - the ScreenBar's three spots in the lamp colour, with soft shared shadows (`lampLight.js`)
  - the wall lamp's wide, shadowless picture light over the frames, with its strip glowing (`wallLamp.js`)
  - a faint warm glow in front of the main display and the MacBook (`screenGlow.js`, not on weak devices)
  - the dusk fill (`RIGS.paralives`)

  The painted pool and shadow catchers of the sketch night are left out, since the
  material draws both.
- **The switch** between afternoon and evening fades over 700 ms (`fade.js`) instead of
  snapping: the sky, fill, sun, lamps and glows together.

## Room translation table

The current treatment is from `STYLE` in `src/sketch.js` and the CSS in `index.html`.
Every target drops the ink.

| Area | Now (sketch theme) | Target (Paralives) |
|------|--------------------|--------------------|
| Walls | slate navy `#3b4256`, flat | warm cream or soft blue, soft light gradient across the wall |
| Floor | warm grey `#6a6c70`, printed tile joints | honey wood boards, or warm terracotta tile with soft painted joints |
| Skirting | oak `#b08a5a` | stays oak, slightly lighter, soft top highlight |
| Window and blind | charcoal frame, slate blind `#6b717b`, drawn glass | white-cream frame, butter or blue blind, sunny tinted glass |
| Carpet | two dark greys from its map | warm pastel rug (terracotta, cream), soft pile feel |
| Desk | mahogany top `#6b3a28`, near-black frame | honey or walnut top with painted grain, soft-black-brown or cream frame |
| Desk mats | charcoal felt | blue or dusty-blue felt |
| Chair | black, mid-grey mesh | a soft colour (dusty blue) with a lighter mesh |
| Displays and Mac Pro | aluminium grey `#a3a6ab` | warm soft silver with a satin sheen and a rim light |
| MacBook, iPad, iPhone, Watch | flat device colours | the same identities in slightly warmed tones, soft sheen |
| 3D printer | white and charcoal, flat palette | cream and warm grey; the spools in candy colours |
| Books and magazine | cream pages, printed covers | the same, with spines in richer accents |
| Figurines and chess | ivory and charcoal, ink | ivory and warm dark brown; figurines keep their colours, softly lit |
| Guitar | own woods | the same, warmer, with a soft sheen on the soundboard |
| Mug, dumbbells, cube | own colours | the same, brightened to pastels where they're grey |
| Cables | sketched cords | soft rounded cords in muted colours, no outline |
| In-world screens | light/dark palette, ribbon wallpaper | warm palette, soft rounded app UI, a cozy wallpaper |
| Paper and background | white or slate paper `#1f2226` | outside the room: a soft warm gradient (day) or dusk (evening) |
| UI cards and buttons | white cards, black 2 px pen border, hard offset shadow, wobbly radii | cream cards, no border, soft blurred shadow, true round radii, pill buttons |
| UI font | Caveat (handwriting) | rounded sans (see UI language) |
| Accent | blue `#2f6fd6` | blue or terracotta (picked in 1b) |
| Loading screen | ink bar with a pen border, loading cube | rounded pill bar in an accent, the cube restyled to match |

## Palette

The exact colours (step 1b). The source is **`src/palette.js`**, and everything else
reads from it. Don't write these hex values anywhere by hand. In JS use `BASE`, or
`paletteFor(currentTheme())` for the theme-dependent set. In CSS use `var(--p-<name>)`,
where camelCase becomes kebab-case (`blueDeep` → `--p-blue-deep`). The plugin in
`vite.config.js` writes them into each page's `<!-- palette -->` marker. These are a
first pass, to be tuned in the lab.

**BASE** (object colours, the same in both themes):

| Token | Hex | For |
|---|---|---|
| cream | `#f6efe2` | walls, cards |
| creamDeep | `#eadfca` | shaded cream, card borders |
| honey | `#d9a66b` | floor boards |
| honeyDeep | `#b98048` | board joints, darker wood |
| walnut | `#8a5a3b` | desk top, dark wood |
| blue | `#7f9cc6` | the accent |
| sageDeep | `#6a8c68` | accent pressed, text on cream |
| sageSoft | `#dfe8d6` | accent wash, focus ring |
| terracotta | `#d98c6a` | warm accent props |
| dustyBlue | `#8fa8c4` | cool accent props |
| butter | `#f2d68a` | yellow props, highlights |
| lavender | `#b9a7cf` | soft accent props |
| rose | `#e3a7a1` | soft accent props |
| silver | `#c9c6c0` | warmed aluminium (displays, Mac Pro, MacBook) |
| spaceGrey | `#6e6a66` | warmed dark device finishes |
| cocoa | `#4a3a33` | the darkest colour in the room (never black) |

**LIGHT / DARK** (follow `theme.js`):

| Token | Light (afternoon) | Dark (evening) |
|---|---|---|
| paper | `#fbf7ef` | `#2a2233` |
| card | `#fffaf1` | `#3a2f3a` |
| cardHover | `#f4ebdc` | `#45384a` |
| ink | `#3d322c` | `#f3e9da` |
| inkDim | `#6a5c52` | `#d6c8b8` |
| inkFaint | `#92857a` | `#a89a8e` |
| accent | `#8fae8b` | `#a6c4a1` |
| shadow | `#6b5a78` | `#1e1628` |
| keyLight | `#ffe2bf` | `#8f95c8` |
| skyLight | `#dfe9f2` | `#3b3a5c` |
| groundLight | `#e7cfa8` | `#2b2230` |
| lampLight | `#ffd9a8` | `#ffc98a` |

## Materials

How each kind of surface is shaded (step 1c). The source is
**`src/materialRecipes.js`**: an object picks a recipe by name, and passes overrides
when it needs another colour: `recipe('plastic', { color: BASE.terracotta })`. These
values are a first pass, to be tuned in the lab.

**Parameters** (implemented by the shader in 2a):

| Param | Meaning |
|---|---|
| `color` | base colour, a `BASE` token; `null` where the object passes its own |
| `wrap` | 0–1, how far light wraps round the shadow side, so nothing goes black |
| `shadeShift` | 0–1, how far the shadow side moves toward the theme's `shadow` tint |
| `sheen` / `sheenWidth` | 0–1, a broad, soft highlight and how wide it is (wide = satin) |
| `rim` | 0–1, the soft rim light that replaces outlines |
| `grain` | `null` or `{ kind: 'wood' \| 'boards' \| 'weave' \| 'felt', scale, contrast }` |
| `opacity` | below 1 for glass only |
| `glow` | 0–1, self-lit (screens, lamp shades) |

**Recipes:**

| Recipe | Colour | wrap | shade | sheen / width | rim | grain | Used for |
|---|---|---|---|---|---|---|---|
| `wood` | walnut | .5 | .35 | .25 / .7 | .25 | wood | desk top, guitar, shelves |
| `floorWood` | honey | .5 | .3 | .2 / .8 | 0 | boards | the floor |
| `wall` | cream | .6 | .4 | 0 | 0 | none | walls, ceiling |
| `paintedTrim` | cream | .5 | .35 | .15 / .8 | .15 | none | skirting, window frame |
| `fabric` | blue | .7 | .4 | .05 / 1 | .35 | weave | chair, blind, rug |
| `felt` | sageDeep | .7 | .4 | 0 | .3 | felt | desk mats |
| `plastic` | per object | .5 | .35 | .35 / .5 | .3 | none | printer, mouse, cube, figurines |
| `rubber` | cocoa | .6 | .3 | .1 / .9 | .25 | none | cables, feet, grips |
| `metal` | silver | .35 | .3 | .55 / .55 | .4 | none | Apple aluminium |
| `darkMetal` | spaceGrey | .35 | .3 | .45 / .55 | .4 | none | space-grey devices, desk frame |
| `ceramic` | per object | .5 | .3 | .4 / .45 | .3 | none | mug, chess pieces |
| `paper` | cream | .7 | .35 | 0 | .1 | none | pages, magazine, notes |
| `glass` | dustyBlue | .4 | .2 | .6 / .3 | .3 | none | window and lamp glass, opacity .35 |
| `screen` | own image | | | | 0 | none | lit screens, glow 1 |
| `lampShade` | butter | | | | 0 | none | glowing shades, glow .8 |

The shader is `createParalivesMaterial()` in **`src/paralivesMaterial.js`** (step
2a), and `styleObject()` in **`src/style.js`** puts it on a model. To see every recipe,
pick "Material recipes" in the lab (`npm run lab`).

**How an object opts in** (Phases 3–6): give its `STYLE` entry in `src/sketch.js` a
`paralives` key. The object's default recipe goes in `recipe`, and any part of another
kind, keyed by material name, goes in `parts`:

```js
display: {
  fill: 0xa3a6ab,
  paralives: { recipe: 'metal', parts: { glass_back: recipe('glass') } },
},
```

Without it, an object is drawn as `plastic` in the colour the sketch look gives it.

For a model whose parts are told apart **by colour rather than name** (the MacBook's
forty anonymous materials, painted through `byColour`), use `paints` instead of
`parts`: `paints: { 0xc9cbcf: recipe('metal') }`, keyed by the paint the sketch look
gives a part. The lookup order is `parts` → `paints` → `recipe` → `plastic`.

**`warm: true`** (Phase 6) moves every sketch paint the object gets, including its
fills, its own colours and the tones a `byMap` reads off its map, through `warmPaint()`
(`src/style.js`):
- black becomes `cocoa` and white becomes `cream`
- a grey keeps its lightness with a little warmth, so silver stays silver
- a real colour keeps its hue, slightly softer and lighter

The object keeps the colour layout the sketch look gave it. Pair it with a recipe, and
use `color: null` on a part recipe to keep that part's warmed colour. The strengths are
the `WARM` numbers in `style.js`.

**Printed details** (5a): what the sketch look prints in ink — the display's lattice,
logo and ports, the Mac Pro's lattice, the chess squares — is drawn on a Paralives
surface by `litPrint()` (`src/sketch.js`). It uses the same distance field and line
width, but mixed into the surface's colour before lighting, with the lines in that
surface's own colour × 0.55 instead of black, so it shades, sheens and rims with the
object. `print()` does this by itself whenever it prints over a Paralives material.

## Screens

What the screens show (Phase 7) is drawn in code from tables of colours. In the
Paralives look `forLook()` (`src/screenLook.js`) hands each table back with every colour
warmed:
- greys keep their lightness, so a dark window's several near-blacks stay apart; darks
  go dusky plum and lights go cream
- real colours are warmed as the props' are
- the accent is replaced with blue (`ACCENT`)

Identity colours such as the macOS traffic lights, the watch's red and the app icons'
brands are only warmed. The ribbon wallpaper has a hand-made warm palette, no ink
outlines, and its tones painted as smooth gradients with soft glowing edges. The phone's
iOS follows the page's chrome: Nunito, icons without ink (lit from above, a bright inner
rim), cream cards and a filled blue play button. The glowing screens stay unlit; the paper tablet's e-ink page is lit paper.

## Colour wheel

Phase 12: a round Colours button in the dock opens a card where a visitor can recolour
the **chair**, the **desk mats** and the **blind**. Each is one even field of colour, so
a new colour can't spoil a print, logo or picture. They pick from a ring of pastel hues
(one fixed saturation and lightness, so every pick stays in the palette) or the palette's
own swatches. The choice is kept for their next visit.

The mug and the rug are left out on purpose: their colour comes from a texture, and a
tint would colour the logo and pattern as well. The Apple devices and the guitar keep
their own colours.

## Answered questions

Arash's answers (2026-10-27). These override the alternatives offered above.

1. **Outlines:** none at all.
2. **Walls:** warm cream.
3. **Floor:** honey wood boards.
4. **UI accent:** soft blue.
5. **Apple devices:** keep their real finishes, only warmed. No pastel.
6. **Font:** Nunito.
