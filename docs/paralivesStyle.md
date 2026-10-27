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

## Colour

- **Base:** warm creams and off-whites (walls, paper, UI cards), not pure white.
- **Wood:** honey, oak and soft walnut, the main warm note of the room.
- **Main pastels:** sage green, dusty blue, terracotta or peach, butter yellow, soft lavender. Desaturated, but clearly coloured, not grey.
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
- **Buttons:** pills. The primary button is filled with an accent (sage or terracotta) with light text. Secondary buttons are cream with accent text. Icon buttons are circles.
- **States:**
  - **Hover:** lifts the button 1–2 px and deepens its shadow.
  - **Press:** squashes it slightly (scale about 0.96) and flattens the shadow.
  - **Focus:** a soft accent ring.
  - **Disabled:** a desaturated wash.
- **Motion:** bouncy but quick. A spring-like ease-out with a small overshoot over 150–250 ms, panels that pop in from about 0.95 scale, and nothing that drags.
- **Icons:** simple, rounded line or duotone icons with round caps, drawn new in-house. The current `public/icons/` set gets redrawn in 9h.
- **The sticker text (`--sticker`):** text set straight on the room keeps a soft cream halo, but loses the hard paper edge.

## Dark mode: a cozy evening

- Not a black night. The room sits in a deep, warm dusk (plum, navy-violet), with the window a soft indigo sky.
- The light comes from the room's own lamps: the ScreenBar's warm pool on the desk, the wall lamp's glow and the screens. Each has a warm, wide falloff.
- Shadows lean violet. Lit areas lean amber. That warm–cool split is what makes it feel cozy.
- The UI follows: deep plum-brown cards, cream text and the same accents a step brighter.

## Room translation table

The current treatment is from `STYLE` in `src/sketch.js` and the CSS in `index.html`.
Every target drops the ink.

| Area | Now (sketch theme) | Target (Paralives) |
|------|--------------------|--------------------|
| Walls | slate navy `#3b4256`, flat | warm cream or soft sage, soft light gradient across the wall |
| Floor | warm grey `#6a6c70`, printed tile joints | honey wood boards, or warm terracotta tile with soft painted joints |
| Skirting | oak `#b08a5a` | stays oak, slightly lighter, soft top highlight |
| Window and blind | charcoal frame, slate blind `#6b717b`, drawn glass | white-cream frame, butter or sage blind, sunny tinted glass |
| Carpet | two dark greys from its map | warm pastel rug (terracotta, cream), soft pile feel |
| Desk | mahogany top `#6b3a28`, near-black frame | honey or walnut top with painted grain, soft-black-brown or cream frame |
| Desk mats | charcoal felt | sage or dusty-blue felt |
| Chair | black, mid-grey mesh | a soft colour (dusty blue or sage) with a lighter mesh |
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
| Accent | blue `#2f6fd6` | sage or terracotta (picked in 1b) |
| Loading screen | ink bar with a pen border, loading cube | rounded pill bar in an accent, the cube restyled to match |

## Answered questions

Arash's answers (2026-10-27). These override the alternatives offered above.

1. **Outlines:** none at all.
2. **Walls:** warm cream.
3. **Floor:** honey wood boards.
4. **UI accent:** sage green.
5. **Apple devices:** keep their real finishes, only warmed. No pastel.
6. **Font:** Nunito.
