import * as THREE from 'three';
import { materialsOf } from './materials.js';
import { currentLook } from './look.js';
import { styleObject } from './style.js';
import { createParalivesMaterial } from './paralivesMaterial.js';
import { recipe } from './materialRecipes.js';
import { BASE } from './palette.js';

/**
 * The sketch theme: the room drawn as an anime still on white paper — flat colour and
 * clean ink outlines — while staying a scene you can orbit.
 *
 * This module does the colour. Each object is painted in one flat tone, lit by nothing
 * in the room, so the colour is exactly the one picked here, whatever the IBL and the
 * tone mapping do to the rest. A shadow tone was tried: cut against a model's faceted
 * normals, the terminator broke a curved part into jagged light and dark shards.
 *
 * The ink is not drawn per object: `sketchOutline.js` draws it from the image, wherever
 * the depth steps or the surface folds. That keeps the lines continuous and their
 * corners round. A sketched mesh is put on `SKETCH_LAYER` so that pass knows which
 * pixels are its own.
 *
 * Material names are carried over, since several modules select parts by them, and the
 * paint is marked `keepColor`, so `darkenScene()` never tints it. The screen is left
 * exactly as it is.
 */

/** The camera layer the outline pass reads the sketched objects from. */
export const SKETCH_LAYER = 5;

/** A transparent material below this opacity is glass, and is not drawn at all. */
export const GLASS_OPACITY = 0.5;

/** The last part id handed out; `sketchOutline.js` inks a seam where two ids meet. */
let parts = 0;

/**
 * Each object's paint. An entry's `paralives` is how the Paralives look draws it
 * (`styleObject()` in `style.js`), in the palette's tokens (`palette.js`). The comments
 * there name the tokens' old warm colours (cream, honey, cocoa, warm silver); the
 * palette has since been cooled, and the same tokens now read misty white, greyed oak,
 * slate navy and plain silver.
 */
export const STYLE = {
  // The aluminium grey of the original: its body material is d4d5d8 at full
  // metalness, which lit reads as a mid grey.
  // In the Paralives look: warm silver satin throughout, its lattice and logo printed
  // in the silver's own darker tone (`litPrint()`).
  display: { fill: 0xa3a6ab, paralives: { recipe: 'metal' } },
  // Ivory and charcoal for the two sides — charcoal rather than black, so the ink of a
  // black piece's own folds still shows on it. The board's frame and dark squares are
  // the charcoal of the black pieces' side, a step darker; its light squares are the
  // cream of `squares`, printed (see `chessSet.js`).
  chess: {
    fill: 0x3a3c41,
    fills: { White_player_001: 0xefe9dc, Black_Player_001: 0x56585e },
    squares: 0xe4d9c2,
    // In the Paralives look: glazed ceramic in the toned sides' colours; the board's
    // squares printed in it, lit (`litPrint()` in `chessSet.js`).
    paralives: { recipe: 'ceramic', tone: true },
  },
  // The 3D printer: one atlas, authored dark and grimy, its tones snapped to flat paint
  // — the light of it white, the darks charcoal, the spools' cardboard tan and their
  // filament slate; no grey between, which the atlas's grime turned into blotches.
  // Pairs of [what the atlas shows, the paint].
  printer: {
    fill: 0xd4d6da,
    palette: [
      [0x989898, 0xf1f1ee],
      // The grime's mid greys are frame too, and would otherwise snap to the slate or
      // the tan below, which are nearer to them than white is.
      [0x707070, 0xf1f1ee],
      [0x585858, 0xf1f1ee],
      [0x202020, 0x2c2e33],
      [0xb08050, 0xd3a86e],
      [0x203a40, 0x3b4a5c],
    ],
    // The bed, which the atlas paints as light as the frame (see `printer.js`).
    bed: 0x2c2e33,
    // The half-printed vase on the bed, in its grey PLA.
    vase: 0xb3b5b9,
    // In the Paralives look: the same atlas colours as a cream frame, warm grey darks,
    // honey cardboard and terracotta filament; the bed cocoa, and the vase on it
    // printed in the spools' terracotta (`printer.js`, `filamentSpools.js`,
    // `printerJob.js` pick these by look).
    paralives: {
      recipe: 'plastic',
      palette: [
        [0x989898, BASE.cream],
        [0x707070, BASE.cream],
        [0x585858, BASE.cream],
        [0x202020, BASE.spaceGrey],
        [0xb08050, BASE.honey],
        [0x203a40, BASE.terracotta],
      ],
      bed: BASE.cocoa,
      vase: BASE.terracotta,
    },
  },
  // The desk: a mahogany top with darker grain streaks drawn on it (`deskMaterials.js`),
  // its trestles' shelves a step darker, its frame near-black; and what is built for
  // it — the riser and the laptop stand's black steel, walnut dowels and felt pads, and
  // the charcoal felt mats (`deskAccessories.js`, `deskMat.js`).
  desk: {
    fill: 0x26272b,
    fills: {
      desk_wood_top: 0x6b3a28,
      desk_wood_shelf: 0x55301f,
      desk_metal_frame: 0x26272b,
      accessory_steel: 0x2c2e33,
      accessory_walnut: 0x7a5236,
      accessory_felt: 0x45474c,
      mat_felt: 0x3a3c41,
    },
    grain: 0x572c1d,
    grainLight: 0x7a4632,
    // In the Paralives look: a walnut top with the shader's grain, a lighter honey
    // shelf, a soft black-brown frame and steel, and blue felt. Walnut, so the desk
    // stands off the honey floor rather than melting into it. The mats are styled by
    // `buildFeltMat()` (`deskMat.js`).
    paralives: {
      parts: {
        desk_wood_top: recipe('wood'),
        desk_wood_shelf: recipe('wood', { color: BASE.honeyDeep }),
        desk_metal_frame: recipe('darkMetal', { color: BASE.cocoa }),
        accessory_steel: recipe('darkMetal', { color: BASE.cocoa }),
        accessory_walnut: recipe('wood'),
        accessory_felt: recipe('felt'),
      },
    },
  },
  // The mirror cube on the desk: its tiles silver, its core black — charcoal, so the
  // ink between the pieces still shows on it.
  cube: {
    fill: 0x2c2e33,
    fills: { Sticker_SPC_SM: 0xc9ccd1 },
    // In the Paralives look: a cocoa core, its mirror tiles warm silver.
    paralives: { recipe: 'plastic', tone: true, parts: { Sticker_SPC_SM: recipe('metal', { color: null }) } },
  },
  // Hornet, the Hollow Knight figure: a red cloak, her white mask with its two black
  // eyes (read off its map, `texel`), the body and horns in the figure's own navy.
  hornet: {
    fill: 0x2a2838,
    fills: {
      Material_006: 0xc8283a,
      Material_007: 0x141414,
      Material_009: 0xeae2e8,
      Cylinder_004__0: 0xf1ece0,
      Material_001: 0x2a2838,
      Material_002: 0x2b2a40,
      Material_003: 0x55546a,
      Material_004: 0x3b343b,
      Material_005: 0x221c28,
    },
    mask: 0xf4f1f4,
    // In the Paralives look (as the other small props): her own colours, toned.
    paralives: { recipe: 'plastic', tone: true },
  },
  // The Knight, Hornet's companion on the riser: his atlas snapped pixel by pixel
  // (`texel`) — the white mask and its eyes, the black body, the slate cloak and nail,
  // with the lightest of the steel a lighter grey — and his body, trim and plinth in
  // the same navy and stone as hers. Pairs of [what the atlas shows, the paint].
  knight: {
    fill: 0x2a2838,
    fills: {
      Material: 0x2a2838,
      Material_001: 0x2b2a40,
      Material_002: 0x55546a,
    },
    palette: [
      [0xe9e9e9, 0xf4f1f4],
      [0xffffff, 0xf4f1f4],
      [0x17191e, 0x1c1b24],
      [0x3a3b48, 0x4b5266],
      [0x5c5d71, 0x4b5266],
      [0x6d7172, 0x4b5266],
      [0x9a9ea4, 0xa3a7ad],
    ],
    paralives: { recipe: 'plastic', tone: true },
  },
  // The Blender mug: its black glaze charcoal, the logo printed white off its map
  // (`texel`), the coffee a dark roast.
  mug: {
    fill: 0x2c2e33,
    logo: 0xf1f0ec,
    fills: { coffee: 0x3a2214 },
    // In the Paralives look: glazed ceramic, the coffee in it matte.
    paralives: { recipe: 'ceramic', tone: true, parts: { coffee: recipe('plastic', { color: null }) } },
  },
  // The room's shell: slate navy walls, a warm grey floor its tile joints are printed
  // on (`floorMaterial.js`), the oak skirting, and the window's frame — the fill — in
  // charcoal. Its glass is drawn (`roomSketch.js`).
  //
  // In the Paralives look (`style.js`): cream walls, a lighter, honey oak skirting, and
  // a floor of honey boards drawn by the shader (`floorWood`). The shell takes the
  // props' shadows but throws none of its own here; the walls are then let cast
  // (`castWallShadows()` in `roomSketch.js`), so the sun, which comes in from the
  // window's side, enters through the window only. What is not listed — the source
  // window's frame — is cream paint.
  room: {
    fill: 0x2c2e33,
    fills: {
      room_wall: 0x3b4256,
      room_floor: 0x6a6c70,
      skirting_wood: 0xb08a5a,
    },
    paralives: {
      recipe: 'paintedTrim',
      castShadow: false,
      parts: {
        room_wall: recipe('wall'),
        room_floor: recipe('floorWood'),
        skirting_wood: recipe('wood', { color: BASE.honey }),
      },
    },
  },
  // The roller blind in the window: slate fabric, its headrail, roller and brackets
  // charcoal.
  blind: {
    fill: 0x2c2e33,
    fills: { Tejido: 0x6b717b },
    // In the Paralives look: butter fabric on cream hardware.
    paralives: {
      recipe: 'paintedTrim',
      parts: { Tejido: recipe('fabric', { color: BASE.butter }) },
    },
  },
  // The office chair's black, with its gas lift in silver (see `byMap` in
  // `sketchObject()`), and the mesh back a mid grey its weave is printed on.
  chair: {
    fill: 0x45474c,
    silver: 0xc9ccd1,
    mesh: 0x76797f,
    // In the Paralives look (`replaceChair.js`): charcoal fabric, as black as the real
    // chair, the gas lift warm silver, the mesh back a shade lighter so it reads apart.
    paralives: {
      recipe: 'fabric',
      fill: BASE.charcoal,
      silver: BASE.silver,
      parts: { phongE5_0: recipe('fabric', { color: BASE.charcoalSoft }) },
    },
  },
  // The acoustic guitar and its stand, part by part, in its own colours; the blacks
  // as charcoal, so their own ink still shows on them.
  guitar: {
    fill: 0x6b3d24,
    fills: {
      Sounboard: 0xe8c48a,
      Wood_Back: 0x7a4426,
      Wood_Sides: 0x7a4426,
      Glossy_Black: 0x34363b,
      Pickguard: 0x34363b,
      Pading: 0x34363b,
      Fretboard: 0x4a3328,
      Bridge: 0x4a3328,
      Markings: 0xf2ece0,
      SaddleNut: 0xf2ece0,
      Brass_polished: 0xd8b064,
      Strings: 0xc4c7cc,
      Stand: 0x9a6038,
    },
    // In the Paralives look: its own woods, toned, with the shader's grain; the
    // blacks and the white inlays plastic, the brass and strings metal.
    paralives: {
      recipe: 'wood',
      tone: true,
      parts: {
        Sounboard: recipe('wood', { color: null }),
        Wood_Back: recipe('wood', { color: null }),
        Wood_Sides: recipe('wood', { color: null }),
        Fretboard: recipe('wood', { color: null }),
        Bridge: recipe('wood', { color: null }),
        Stand: recipe('wood', { color: null }),
        Glossy_Black: recipe('plastic', { color: null }),
        Pickguard: recipe('plastic', { color: null }),
        Pading: recipe('plastic', { color: null }),
        Markings: recipe('plastic', { color: null }),
        SaddleNut: recipe('plastic', { color: null }),
        Brass_polished: recipe('metal', { color: null }),
        Strings: recipe('metal', { color: null }),
      },
    },
  },
  // The BenQ ScreenBar Halo: a light grey tube, its clamp and caps charcoal, and the
  // reflector under it warm white, standing for the lamp.
  screenbar: {
    fill: 0x3a3c41,
    fills: { Light_Grey: 0xc3c6cb, Reflector: 0xf4ecd8 },
    // In the Paralives look: warm metal, the reflector under it cream paint.
    paralives: { recipe: 'darkMetal', tone: true, parts: {
      Light_Grey: recipe('metal', { color: null }),
      Reflector: recipe('paintedTrim', { color: null }),
    } },
  },
  // The AirPods Max, as the Space Grey pair they were baked as: the cups' dark grey
  // aluminium, the cushions and headband canopy near-black, the steel arms lighter, the
  // holes darkest — each kept light enough for its own ink to show on it. Pairs of
  // [what the bake shows, the paint].
  airpods: {
    fill: 0x5d6168,
    palette: [
      [0x486060, 0x5d6168],
      [0x486078, 0x5d6168],
      [0x303048, 0x393b40],
      [0x181830, 0x393b40],
      [0x181818, 0x26272b],
      [0xd8d8d8, 0xa3a7ad],
    ],
    // In the Paralives look: metal in its own toned tones.
    paralives: { recipe: 'metal', tone: true },
  },
  // The MacBook: silver aluminium, its keyboard, bezel and ports charcoal, its key
  // legends off-white. Painted by each material's own base colour (`byColour`), the
  // nearest of these [what the model has, the paint]; `fills` for the parts whose base
  // colour is only a texture's white.
  macbook: {
    fill: 0xc9cbcf,
    byColour: [
      [0xd8d9db, 0xc9cbcf],
      [0x6a6a6c, 0x8d9096],
      [0x101010, 0x303237],
      [0xffffff, 0xeceae4],
    ],
    fills: {
      LtEafgAVRolQqRw: 0xc9cbcf,
      JvMFZolVCdpPqjj: 0x303237,
      ZCDwChwkbBfITSW: 0x303237,
    },
    // In the Paralives look, by the sketch paint each part gets: the aluminium warm
    // silver satin, the greys warm space grey, the near-black keys and bezel cocoa —
    // never black — and the logo and legends cream. A paint missing here is silver.
    paralives: {
      recipe: 'metal',
      paints: {
        0xc9cbcf: recipe('metal'),
        0x8d9096: recipe('darkMetal'),
        0x303237: recipe('plastic', { color: BASE.cocoa }),
        0xeceae4: recipe('plastic', { color: BASE.cream }),
      },
    },
  },
  // The Mac Pro's aluminium; its logos and rear I/O panel in charcoal.
  macPro: {
    fill: 0xc4c7cc,
    fills: { PlscZKCkDvyYAPH: 0x3a3c41, qQMLnQQNJCeQZlf: 0x3a3c41 },
    // In the Paralives look: warm silver satin, the two charcoal parts warm space grey,
    // and the lattice's holes printed in the silver's darker tone (`macPro.js`).
    paralives: {
      recipe: 'metal',
      parts: {
        PlscZKCkDvyYAPH: recipe('darkMetal'),
        qQMLnQQNJCeQZlf: recipe('darkMetal'),
      },
    },
  },
  // The e-ink paper tablet's slab; its page is the drawn CV (`paperTablet.js`). In the
  // Paralives look the slab is warm grey plastic.
  paperTablet: {
    fill: 0x5d6168,
    paralives: { recipe: 'plastic', parts: { Material: recipe('plastic', { color: BASE.spaceGrey }) } },
  },
  // The books' paper edges, cream; their covers are drawn (`bookCovers.js`).
  books: { fill: 0xefe8d8, paralives: { recipe: 'paper', tone: true } },
  // The second pile of books, one atlas of real covers: each flat face painted the tone
  // its patch is nearest to on average (`facets`), so a cover is one colour. Pairs of
  // [what the atlas shows, the paint].
  booksSet: {
    fill: 0x3d3f46,
    fills: { Book_Pages: 0xf1ece0 },
    palette: [
      [0x393842, 0x3d3f46],
      [0xb8af99, 0xe4dccb],
      [0xc17146, 0xd9773f],
      [0xd7d1c2, 0xf1ece0],
      [0x0b0a0b, 0x26272b],
      [0x163336, 0x1f4a4d],
      [0x586667, 0x6f7f80],
      [0x923a21, 0xa8442a],
    ],
    // In the Paralives look (`booksSet.js`): the same atlas colours painted in the
    // room's accents — the spines blue, dusty blue, terracotta and rose, the darks cocoa —
    // and the open book's pages cream paper.
    paralives: {
      recipe: 'paper',
      parts: { Book_Pages: recipe('paper') },
      palette: [
        [0x393842, BASE.cocoa],
        [0xb8af99, BASE.creamDeep],
        [0xc17146, BASE.terracotta],
        [0xd7d1c2, BASE.cream],
        [0x0b0a0b, BASE.cocoa],
        [0x163336, BASE.blueDeep],
        [0x586667, BASE.dustyBlue],
        [0x923a21, BASE.rose],
      ],
    },
  },
  // The floor socket: a white plastic face, its lid and frame metal, brass screws,
  // black rubber; the back box (sunk in the desk) a mid grey.
  floorSocket: {
    fill: 0xeeeeea,
    fills: {
      CAJA: 0x8d9096,
      CAUCHO: 0x34363b,
      METAL: 0xc9ccd1,
      NIKEL: 0xa3a7ad,
      TORNILLOS: 0xc89b45,
    },
    // In the Paralives look: a cream plastic face, its frame, nickel and brass screws metal.
    paralives: { recipe: 'plastic', tone: true, parts: {
      METAL: recipe('metal', { color: null }),
      NIKEL: recipe('metal', { color: null }),
      TORNILLOS: recipe('metal', { color: null }),
      CAUCHO: recipe('rubber', { color: null }),
    } },
  },
  // The iPad Pro in Space Grey, painted by each material's own grey (`byColour`):
  // the frame and back the mid grey, the bezel and camera bump near-black, the lens
  // rings lighter. Its screen is drawn, not painted (`deskApple.js`).
  ipad: {
    fill: 0x5d6168,
    byColour: [
      [0x535353, 0x5d6168],
      [0x4c4c4c, 0x5d6168],
      [0x707070, 0x6e7279],
      [0x7b7b7b, 0x6e7279],
      [0x8a8a8a, 0x8d9096],
      [0x2f2f2f, 0x393b40],
      [0x191919, 0x26272b],
    ],
    fills: { Material_17: 0x26272b, Custom_1: 0x393b40, Custom_2: 0x393b40 },
    paralives: { recipe: 'metal', tone: true },
  },
  // The Apple Pencil: white, its flat side and tip a soft grey.
  pencil: {
    fill: 0xf1f0ec,
    fills: { 'Plastic.001': 0xa3a7ad },
    paralives: { recipe: 'plastic', tone: true },
  },
  // The Apple Watch SE, in the black it wears on the desk: the case a charcoal light
  // enough for its own ink to show on it, the sport band a step darker, the crown's
  // steel light grey. Its face is the lit screen of `watchFace.js`.
  watch: {
    fill: 0x34363b,
    fills: {
      aluminium: 0x45474c,
      White: 0x34363b,
      Black: 0x26272b,
      Black_glass: 0x26272b,
      Steel: 0xa3a7ad,
      Steel_2: 0xa3a7ad,
    },
    // Dark metal in the colours above, not the recipe's space grey: the band and case
    // dark, the crown light.
    paralives: { recipe: recipe('darkMetal', { color: null }), tone: true },
  },
  // Black Titanium, a charcoal light enough for the ink of its own edges to show on it.
  iphone: {
    fill: 0x505257,
    fills: {
      // The lenses' black faces and rims, a step darker than the titanium.
      hUlRcbieVuIiOXG: 0x2f3135,
      EuTsEfyoAnyJIih: 0x2f3135,
      fkUApOHLQsMUdfd: 0x2f3135,
      // The Apple logo, lifted so it reads on the flat back.
      dwrMminMXjXXeek: 0x8a8d93,
    },
    // Dark metal in the titanium above, not the recipe's silver.
    paralives: { recipe: recipe('darkMetal', { color: null }), tone: true },
  },
  // The props painted in the colours their modules already give them (`own`): the
  // keyboard, trackpad and mouse, the outlet and the power strips, the leads' plugs and
  // cords, the remote, the cable combs, the frames and the sticky notes. A near-black is
  // lifted to `INK_FLOOR` so the ink of its own edges still shows on it. In the
  // Paralives look: plastic in those colours, toned.
  own: { own: true, paralives: { recipe: 'plastic', tone: true } },
  // The cords of `cable.js`: their own colours, as `own`, but rubber in the Paralives look.
  cord: { own: true, paralives: { recipe: 'rubber', tone: true } },
  // The USB-C leads (`usbCable.js`): rubber in their own white, untoned so it stays white
  // rather than cream — `cord`'s rubber would paint them cocoa.
  usbCord: { own: true, paralives: { recipe: recipe('rubber', { color: null }) } },
  // Three of those with a Paralives look of their own (`style.js`), drawn as `own` in
  // the sketch look. `color: null` keeps a part in its own colour: the frames'
  // backing board, the lamp's warm strip.
  // The wall frames: near-black metal with a tight sheen, the prints on paper with their
  // own pictures (`keepMaps` in `wallFrames.js`), the mount cream, the backing board its
  // own colour.
  frames: {
    own: true,
    paralives: {
      recipe: 'paper',
      parts: {
        Gold_14k: recipe('darkMetal', { color: 0x1e1f22, sheen: 0.6, sheenWidth: 0.4, rim: 0.5 }),
        Papier_blanc: recipe('paper'),
        material: recipe('paintedTrim', { color: null }),
      },
    },
  },
  // The Paralives look's window (`roomWindow.js`): its frame, mullion and sashes in the
  // picture frames' near-black metal, the handles in brushed aluminium.
  roomWindow: {
    fill: 0x2f3134,
    fills: { Window_handle: 0xa3a7ad },
    paralives: {
      recipe: recipe('darkMetal', { color: 0x1e1f22, sheen: 0.6, sheenWidth: 0.4, rim: 0.5 }),
      parts: { Window_handle: recipe('metal') },
    },
  },
  // The candle beside the chess board: an old brass chamberstick and an ivory candle.
  // `candle.js` names the two parts, which share one material in the model.
  candle: {
    fill: 0x6e5c4a,
    fills: { Wax: 0xe9e4d6 },
    paralives: {
      parts: {
        Holder: recipe('darkMetal', { color: 0x6e5c4a }),
        Wax: recipe('paper', { color: 0xe9e4d6, sheen: 0.15, sheenWidth: 0.8 }),
      },
    },
  },
  // The soldering kit (`solderingKit.js` names its parts), in the source's own colours,
  // sampled off its Sketchfab preview (the download came without its maps) and lifted
  // out of that render's studio dark: a bright blue silicone mat, a light grey station, a
  // pale iron, green boards with silver chip lids and near-black parts. The one green in
  // the room, asked for: it is the kit's.
  solderingKit: {
    fill: 0x3179bf,
    fills: { Station: 0xb3b6c4, Iron: 0xc1cbce, Board: 0x3d8a4e, Chip: 0x9ea5a2, Parts: 0x2a3034 },
    paralives: {
      parts: {
        Mat: recipe('rubber', { color: 0x3179bf }),
        Station: recipe('plastic', { color: 0xb3b6c4 }),
        Iron: recipe('plastic', { color: 0xc1cbce }),
        Board: recipe('plastic', { color: 0x3d8a4e }),
        Chip: recipe('metal', { color: 0x9ea5a2 }),
        Parts: recipe('plastic', { color: 0x2a3034 }),
      },
    },
  },
  // The telescope (`telescope.js` names its two parts): in the Paralives look the body is
  // painted per piece over white (black tube, silver legs…), so its colour here is only
  // the sketch look's; the glass a deep blue-black with a sheen.
  telescope: {
    fill: 0x2a2b30,
    fills: { Lenses: 0x0d1220 },
    paralives: {
      parts: {
        Body: recipe('plastic', { color: 0x2a2b30 }),
        Lenses: recipe('plastic', { color: 0x0d1220, sheen: 0.6, sheenWidth: 0.3 }),
      },
    },
  },
  // The wall lamp: a warm space-grey bar and arm, a cocoa switch, the strip glowing.
  wallLamp: {
    own: true,
    paralives: {
      parts: {
        Metal: recipe('darkMetal'),
        Plastic: recipe('rubber'),
        Emissive: recipe('lampShade', { color: null }),
      },
    },
  },
  // The wall outlet: a cream plate, cocoa sockets.
  outlet: {
    own: true,
    paralives: {
      parts: {
        Wall_socket_white: recipe('plastic', { color: BASE.cream }),
        Wall_socket_black: recipe('rubber'),
      },
    },
  },
  // The rug's two greys, read off its map (`#8b8b8b`, `#656867`) and darkened as the
  // room's floor is, pixel by pixel so its pattern stays (`texel`).
  carpet: {
    fill: 0x4a4b4f,
    palette: [[0x8b8b8b, 0x5c5d61], [0x656867, 0x424448]],
    // In the Paralives look both greys become the one dark grey (`rug`), in fabric: the
    // 128² map has stray light pixels that snapped to cream showed as flecks.
    // It casts no shadow, as `carpet.js` has it: a 1 cm pile on the floor only z-fights.
    paralives: {
      recipe: 'fabric',
      castShadow: false,
      palette: [[0x8b8b8b, BASE.rug], [0x656867, BASE.rug]],
    },
  },
};

/**
 * The darkest a prop painted in its own colour (`STYLE.own`) is drawn: a charcoal, not
 * black, so the ink of its edges still parts from it.
 */
const INK_FLOOR = new THREE.Color(0x2b2c31);

/**
 * The lit screen under `root`: the biggest mesh whose material glows from a map — the
 * rule `panelOf()` in `resume/screen.js` finds it by. Only the biggest: a model may glow
 * elsewhere too (the display's mount bolts do), and those are painted like the rest.
 */
export function screenOf(root) {
  let best = null;
  let bestArea = 0;
  const size = new THREE.Vector3();
  root.traverse((node) => {
    if (!node.isMesh || node.userData.overlay || !node.material?.emissiveMap) return;
    node.geometry.computeBoundingBox();
    const [a, b] = node.geometry.boundingBox.getSize(size).toArray().sort((x, y) => y - x);
    if (a * b > bestArea) {
      bestArea = a * b;
      best = node;
    }
  });
  return best;
}

/**
 * Drops every connected piece of `geometry` smaller than `minSize` across, in the
 * geometry's own units — bolts, screw heads, ports: detail a drawing leaves out. Pieces
 * are found by shared vertex positions, since a mesh splits a vertex wherever its normal
 * or UV changes.
 */
export function dropSmallParts(geometry, minSize) {
  const position = geometry.attributes.position;
  const index = geometry.index;
  const count = index ? index.count : position.count;
  const vertex = (i) => (index ? index.getX(i) : i);

  const idOf = new Map();
  const parent = [];
  const find = (x) => {
    while (parent[x] !== x) x = parent[x] = parent[parent[x]];
    return x;
  };
  const node = (v) => {
    const key = `${position.getX(v).toFixed(5)},${position.getY(v).toFixed(5)},${position.getZ(v).toFixed(5)}`;
    let id = idOf.get(key);
    if (id === undefined) {
      id = parent.length;
      parent.push(id);
      idOf.set(key, id);
    }
    return id;
  };

  const nodes = new Int32Array(count);
  for (let i = 0; i < count; i++) nodes[i] = node(vertex(i));
  for (let i = 0; i + 2 < count; i += 3) {
    const a = find(nodes[i]);
    parent[find(nodes[i + 1])] = a;
    parent[find(nodes[i + 2])] = a;
  }

  const boxes = new Map();
  const p = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const root = find(nodes[i]);
    if (!boxes.has(root)) boxes.set(root, new THREE.Box3());
    boxes.get(root).expandByPoint(p.fromBufferAttribute(position, vertex(i)));
  }

  const size = new THREE.Vector3();
  const kept = [];
  for (let i = 0; i + 2 < count; i += 3) {
    boxes.get(find(nodes[i])).getSize(size);
    if (Math.max(size.x, size.y, size.z) < minSize) continue;
    kept.push(vertex(i), vertex(i + 1), vertex(i + 2));
  }
  if (kept.length === count) return;
  geometry.setIndex(kept);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

/**
 * Replaces `mesh`'s geometry with one flat quad over the same bounds, on the side its
 * faces look out of — for a surface that is flat but was modelled busy: the display's
 * back is a plate cut full of holes, and every hole rim drew as a dot of ink.
 *
 * The quad's UVs run left to right and bottom to top *as seen from in front of it, the
 * world's way up*, so a `print()` on it reads the right way round. Its size, in the
 * geometry's units, and its frame are kept on `geometry.userData.quad`; `onQuad()`
 * places a point of the model's own space on a print.
 */
export function flattenToQuad(mesh) {
  const old = mesh.geometry;
  old.computeBoundingBox();
  const box = old.boundingBox;
  const size = box.getSize(new THREE.Vector3()).toArray();
  const thin = size.indexOf(Math.min(...size));
  const [a, b] = [0, 1, 2].filter((axis) => axis !== thin);

  // Which way the surface faces: the sign its normals lean along the thin axis.
  const normals = old.attributes.normal;
  let lean = 0;
  for (let i = 0; i < normals.count; i++) lean += normals.array[i * 3 + thin];
  const sign = lean < 0 ? -1 : 1;
  // Set a hair proud of the surface — 0.2% of its span — so a part lying flush with it
  // (the display's band of shell between the plate's strips) does not fight it for depth.
  const proud = Math.max(size[a], size[b]) * 0.002;
  const plane = (sign < 0 ? box.min.getComponent(thin) : box.max.getComponent(thin)) + sign * proud;

  const corner = (ua, ub) => {
    const v = new THREE.Vector3();
    v.setComponent(thin, plane);
    v.setComponent(a, ua ? box.max.getComponent(a) : box.min.getComponent(a));
    v.setComponent(b, ub ? box.max.getComponent(b) : box.min.getComponent(b));
    return v;
  };
  const corners = [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)];
  const normal = new THREE.Vector3().setComponent(thin, sign);

  // The viewer's right and up on the quad, in its own space.
  mesh.updateWorldMatrix(true, false);
  const toLocal = new THREE.Matrix3().setFromMatrix4(mesh.matrixWorld).invert();
  const worldNormal = normal.clone().applyMatrix3(new THREE.Matrix3().setFromMatrix4(mesh.matrixWorld)).normalize();
  const worldUp = Math.abs(worldNormal.y) > 0.9 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0);
  const up = worldUp.clone().applyMatrix3(toLocal);
  up.addScaledVector(normal, -up.dot(normal)).normalize();
  const right = new THREE.Vector3().crossVectors(up, normal).normalize();

  const centre = box.getCenter(new THREE.Vector3()).setComponent(thin, plane);
  const along = corners.map((c) => [c.clone().sub(centre).dot(right), c.clone().sub(centre).dot(up)]);
  const width = Math.max(...along.map(([x]) => x)) * 2;
  const height = Math.max(...along.map(([, y]) => y)) * 2;

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners.flatMap((c) => c.toArray()), 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(corners.flatMap(() => normal.toArray()), 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(along.flatMap(([x, y]) => [x / width + 0.5, y / height + 0.5]), 2));
  // Wound so the front face is the one the normal points out of.
  const face = new THREE.Vector3().crossVectors(corners[1].clone().sub(corners[0]), corners[2].clone().sub(corners[0]));
  geometry.setIndex(face.dot(normal) > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  geometry.userData.quad = { width, height, centre, right, up };

  mesh.geometry = geometry;
  old.dispose();
}

/**
 * Where a point of the mesh's own space lands on a print of its quad, in `print()`'s
 * units: from the middle, x to the right, y down, as seen from in front.
 */
export function onQuad(geometry, point) {
  const { centre, right, up } = geometry.userData.quad;
  const offset = point.clone().sub(centre);
  return [offset.dot(right), -offset.dot(up)];
}

/**
 * The ink every line in the drawing is made with, outlines and prints alike, so the two
 * cannot drift apart. `halfWidth` is half a line's width in drawing-buffer pixels; the
 * outline pass (`sketchOutline.js`) sets it each frame from its own. `depth` is how a
 * line's weight follows its distance: full at `near` (cm), and between `min` and `max`
 * times that elsewhere. The outline is also drawn finer on an object small on screen
 * (see `sketchOutline.js`).
 */
export const INK = {
  color: new THREE.Color(0x000000),
  halfWidth: { value: 1.5 },
  depth: { near: 160, min: 0.8, max: 1.15 },
};

/**
 * How far from a line a print's distance field reaches, in the print's units: a texel
 * farther than this reads as this far. It caps how wide a printed line can be drawn,
 * and the lines fade out before they would reach it.
 */
const FIELD_REACH = 0.5;

/** The resolution prints are drawn at, in texels per unit (centimetres, here). */
const PRINT_PER_UNIT = 30;

const printVertex = /* glsl */ `
  uniform mat3 toField;
  varying vec2 vField;
  varying float vDepth;
  void main() {
    vField = ( toField * vec3( uv, 1.0 ) ).xy;
    vec4 mv = modelViewMatrix * vec4( position, 1.0 );
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const printFragment = /* glsl */ `
  uniform sampler2D field;
  uniform vec2 size;
  uniform vec3 paper;
  uniform vec3 ink;
  uniform vec3 fill;
  uniform float halfWidth;
  uniform float finest;
  uniform float hold;
  varying vec2 vField;
  varying float vDepth;
  void main() {
    // How far this point is from the nearest printed line, and how much of the print
    // one pixel covers here — both in the print's units.
    vec4 print = texture2D( field, vField );
    float distance = print.r * ${FIELD_REACH.toFixed(3)};
    vec2 at = vField * size;
    vec2 dx = dFdx( at ), dy = dFdy( at );
    float pixel = max( length( dx ), length( dy ) );
    // How much of the print one pixel covers *across the nearest line*: the distance
    // grows one unit per unit away from a line, so its own screen gradient says it. A
    // surface seen at a slant is foreshortened one way only, and a line along the
    // foreshortening would otherwise be drawn as wide as one across it. Right on a
    // line's centre that gradient cancels out, so it is never taken below the least a
    // pixel can cover.
    float across = max( length( vec2( dFdx( distance ), dFdy( distance ) ) ), min( length( dx ), length( dy ) ) );
    across = min( across, pixel );
    // The line's half-width, in pixels as the outline draws its own, then in units.
    float weight = clamp( ${INK.depth.near.toFixed(1)} / vDepth, ${INK.depth.min.toFixed(2)}, ${INK.depth.max.toFixed(2)} );
    // Never wider than the print's own pattern allows (finest): a dense pattern seen
    // from afar is drawn with a finer pen rather than run together into a smudge.
    float reach = min( halfWidth * weight * across, finest );
    // A pattern that has to read at any distance (\`hold\`) keeps a pen of a pixel at
    // the least, rather than thinning away below it.
    reach = mix( reach, max( reach, across * 0.5 ), hold );
    float line = 1.0 - smoothstep( reach - across * 0.5, reach + across * 0.5, distance );
    // Farther still, where even that pen is under a pixel, the print fades to paint —
    // unless it is held.
    line *= max( smoothstep( 0.12, 0.35, finest / pixel ), hold );
    // Filled shapes (a logo, a label) are printed as they are, not thickened like a line,
    // and in their own colour; the lines go over them.
    gl_FragColor = vec4( mix( mix( paper, fill, print.g ), ink, line ), 1.0 );
    #include <colorspace_fragment>
  }
`;

/**
 * The exact Euclidean distance transform (Felzenszwalb and Huttenlocher): `grid` holds
 * 0 on ink and a huge number elsewhere, and comes back holding each cell's squared
 * distance, in cells, to the nearest ink.
 */
function distanceTransform(grid, width, height) {
  const INF = 1e20;
  const n = Math.max(width, height);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  const line = (length, read, write) => {
    for (let q = 0; q < length; q++) f[q] = read(q);
    let k = 0;
    v[0] = 0;
    z[0] = -INF;
    z[1] = INF;
    for (let q = 1; q < length; q++) {
      let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) {
        k--;
        s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < length; q++) {
      while (z[k + 1] < q) k++;
      d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
    }
    for (let q = 0; q < length; q++) write(q, d[q]);
  };
  for (let x = 0; x < width; x++) {
    line(height, (y) => grid[y * width + x], (y, value) => { grid[y * width + x] = value; });
  }
  for (let y = 0; y < height; y++) {
    line(width, (x) => grid[y * width + x], (x, value) => { grid[y * width + x] = value; });
  }
}

/**
 * Paints a surface with ink lines that are drawn the way the outline is: a printed line
 * keeps the outline's black and its width *on screen* at any distance, rather than a
 * width fixed on the object that greys and thins from afar and fattens up close.
 *
 * `draw(ctx)` draws the print in hairlines and fills, in units, origin at the middle, x
 * right and y down as seen from in front, over `width` × `height`. It is drawn twice: its
 * strokes become a distance field, inked wherever the distance is under the line's
 * half-width in pixels; its fills are kept as they are, so a logo or a label keeps its
 * own shape instead of thickening like a line. `toField` maps the surface's UVs onto the print, 0…1 across.
 * `fill` is the fills' colour, ink by default. `finest` caps a line's half-width in units, for a pattern whose lines lie close: past
 * that, from afar, the lines are drawn finer instead of running together. `hold` keeps
 * them a pixel wide at the least and never fades them out, for a pattern that has to
 * read from anywhere in the room even as a dense texture: the Mac Pro's lattice.
 */
export function printMaterial(paper, width, height, draw, { toField = new THREE.Matrix3(), side, finest = 0.2, fill = INK.color, hold = false } = {}) {
  const perUnit = PRINT_PER_UNIT;
  const w = Math.max(1, Math.round(width * perUnit));
  const h = Math.max(1, Math.round(height * perUnit));
  // One pass for the strokes and one for the fills: the other kind is skipped by
  // stubbing its calls on that pass's context.
  const layer = (keep) => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.translate(w / 2, h / 2);
    ctx.scale(perUnit, perUnit);
    ctx.fillStyle = ctx.strokeStyle = '#000';
    ctx.lineCap = ctx.lineJoin = 'round';
    // A hairline: the field gives the line its weight.
    ctx.lineWidth = 1.2 / perUnit;
    if (keep === 'strokes') ctx.fill = ctx.fillText = () => {};
    else ctx.stroke = ctx.strokeText = () => {};
    draw(ctx);
    return ctx.getImageData(0, 0, w, h).data;
  };
  const strokes = layer('strokes');
  const fills = layer('fills');

  const grid = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) grid[i] = strokes[i * 4 + 3] > 100 ? 0 : 1e20;
  distanceTransform(grid, w, h);
  // Red the distance to a line, green the fills. Stored bottom row first: a texture's
  // first row is at v = 0, the canvas's at the top.
  const data = new Uint8Array(w * h * 2);
  const reach = FIELD_REACH * perUnit;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const from = y * w + x;
      const to = ((h - 1 - y) * w + x) * 2;
      data[to] = Math.round(Math.min(Math.sqrt(grid[from]) / reach, 1) * 255);
      data[to + 1] = fills[from * 4 + 3];
    }
  }
  const field = new THREE.DataTexture(data, w, h, THREE.RGFormat, THREE.UnsignedByteType);
  // Rows are packed tight, two bytes a texel, whatever the width.
  field.unpackAlignment = 1;
  field.minFilter = THREE.LinearMipmapLinearFilter;
  field.magFilter = THREE.LinearFilter;
  field.generateMipmaps = true;
  field.needsUpdate = true;

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      field: { value: field },
      size: { value: new THREE.Vector2(width, height) },
      paper: { value: new THREE.Color(paper) },
      ink: { value: INK.color },
      fill: { value: new THREE.Color(fill) },
      halfWidth: INK.halfWidth,
      finest: { value: finest },
      hold: { value: hold ? 1 : 0 },
      toField: { value: toField },
    },
    vertexShader: printVertex,
    fragmentShader: printFragment,
    side: side ?? THREE.FrontSide,
  });
  mat.userData.keepColor = true;
  mat.userData.sketch = true;
  mat.userData.printed = true;
  mat.userData.paper = paper;
  return mat;
}

/**
 * Prints onto a quad made by `flattenToQuad()` (see `printMaterial()`): a logo, a row of
 * ports, a label. The quad keeps its paint round the ink. Printing again replaces the
 * earlier print.
 */
export function print(mesh, draw, { finest } = {}) {
  const { width, height } = mesh.geometry.userData.quad;
  const old = mesh.material;
  const lit = Boolean(old.userData.paralives);
  const paper = !lit && old.userData.paper ? old.userData.paper : `#${old.color.getHexString()}`;
  const printed = printMaterial(paper, width, height, draw, { side: old.side, finest });
  printed.name = old.name;
  // On a Paralives surface the print is drawn into it and lit with it.
  const mat = lit ? litPrint(printed, old) : printed;
  if (old.userData.printed) {
    (old.uniforms?.field ?? old.userData.paralives.pvField).value.dispose();
    old.dispose();
  }
  mesh.material = mat;
}

/** How dark a print's lines are on a Paralives surface: that surface's colour times this. */
const LIT_PRINT_INK = 0.55;

/**
 * A `printMaterial()` result drawn on the Paralives material `under` (`style.js`):
 * `under`'s recipe and colour, with the print's field mixed into it before it is lit
 * (`createParalivesMaterial()`'s `print`). The lines — and a fill left at the ink's
 * black — take the surface's own colour, darker (`LIT_PRINT_INK`), rather than black:
 * engraved or painted on, not inked over. A fill of its own colour keeps it.
 */
export function litPrint(printed, under) {
  const u = printed.uniforms;
  // The print's own paper: `under`'s colour for print(), the light squares on the board.
  const base = u.paper.value.clone();
  const ink = base.clone().multiplyScalar(LIT_PRINT_INK);
  const fill = u.fill.value.equals(INK.color) ? ink : u.fill.value;
  const mat = createParalivesMaterial(under.userData.recipe, {
    name: printed.name || under.name,
    color: base,
    side: printed.side,
    map: under.map,
    vertexColors: under.vertexColors,
    print: {
      field: u.field.value,
      size: u.size.value,
      toField: u.toField.value,
      finest: u.finest.value,
      hold: u.hold.value,
      fill,
      ink,
      reach: FIELD_REACH,
      depth: INK.depth,
      halfWidth: INK.halfWidth,
    },
  });
  mat.userData.keepColor = true;
  mat.userData.printed = true;
  // The field is the new material's now; only the print's own shader goes.
  printed.dispose();
  return mat;
}

/** The size a `texel` map is upsampled towards before it is snapped. */
const TEXEL_SIZE = 1024;

/**
 * `source`'s map with every pixel snapped to the flat tones of a `byMap` entry — two by
 * brightness (`threshold`, `light`, the style's fill below it), or the nearest of a
 * `palette` — for a part whose detail is finer than its triangles. Sampled as the source
 * map is, so it lands where the original did.
 */
export function texelMap(source, { threshold = 0.5, light, palette }, style) {
  const map = source.map ?? source.emissiveMap;
  const image = map.image;
  // Upsampled smoothly before it is snapped: snapped at its own size, a small map's
  // edges come out as stair-steps — the mug's 256² logo did — where a smooth upsample
  // puts the snap's edge between its pixels.
  const up = Math.max(1, Math.min(4, Math.floor(TEXEL_SIZE / Math.max(image.width, image.height))));
  const canvas = document.createElement('canvas');
  canvas.width = image.width * up;
  canvas.height = image.height * up;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = pixels.data;

  // The canvas holds sRGB, as the colours are written: their bytes as they are, not
  // three's linear working values.
  const bytes = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
  const dark = bytes(style.fills?.[source.name] ?? style.fill);
  const bright = light === undefined ? [255, 255, 255] : bytes(light);
  const pairs = (palette ?? []).map(([seen, paint]) => [[(seen >> 16) & 255, (seen >> 8) & 255, seen & 255], bytes(paint)]);
  for (let i = 0; i < data.length; i += 4) {
    let out;
    if (pairs.length) {
      let nearest = Infinity;
      for (const [[r, g, b], paint] of pairs) {
        const d = (data[i] - r) ** 2 + (data[i + 1] - g) ** 2 + (data[i + 2] - b) ** 2;
        if (d < nearest) {
          nearest = d;
          out = paint;
        }
      }
    } else {
      const luma = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
      out = luma > threshold ? bright : dark;
    }
    [data[i], data[i + 1], data[i + 2]] = out;
  }
  ctx.putImageData(pixels, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = map.wrapS;
  texture.wrapT = map.wrapT;
  texture.flipY = map.flipY;
  texture.channel = map.channel;
  texture.offset.copy(map.offset);
  texture.repeat.copy(map.repeat);
  texture.anisotropy = 8;
  return texture;
}

/**
 * Colours `mesh` from `source`'s map (see `byMap` in `sketchObject()`).
 *
 * Two ways to pick a colour from what the map shows: `{ threshold, light }`, two tones
 * split on brightness, or `{ palette }`, pairs `[seen, paint]` where the colour the map
 * shows snaps to the nearest `seen` and is painted `paint`.
 *
 * The map is read once at each triangle's middle. By default the geometry is unshared
 * for it, so a boundary between tones follows the triangles' edges cleanly. With
 * `perVertex` the mesh keeps its index and each vertex takes the tone most of its
 * triangles read — for a mesh something else holds by its vertices (`printerJob.js`
 * animates the printer's carriage through them); a boundary inside one patch of the
 * map then blends across a triangle.
 *
 * `facets` reads a whole flat face at once instead: triangles joined along an edge and
 * facing the same way are one facet, and the facet takes the tone of the map's average
 * over it. For a box of a model whose faces each carry a whole picture — the book set's
 * covers, two triangles apiece, which read at their two middles could split one cover
 * into two colours.
 *
 * `despeckle` (a number of passes) then gives a triangle the tone its edge neighbours
 * agree on, where at least two of them do and it differs: a spot of grime in the map
 * that would otherwise be a lone patch of another paint — the filament rolls' flanges
 * read the odd grey triangle as the printer frame's white.
 */
export function toneByMap(mesh, source, { threshold, light, palette, perVertex = false, facets = false, despeckle = 0 }, style) {
  // A model lit by its emissive map alone (the book set's) is read off that instead.
  const { image } = source.map ?? source.emissiveMap;
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const at = (u, v) => {
    // glTF maps are not flipped: v runs down the image.
    const x = Math.min(canvas.width - 1, Math.max(0, Math.floor((u - Math.floor(u)) * canvas.width)));
    const y = Math.min(canvas.height - 1, Math.max(0, Math.floor((v - Math.floor(v)) * canvas.height)));
    const i = (y * canvas.width + x) * 4;
    return [data[i], data[i + 1], data[i + 2]];
  };

  const dark = new THREE.Color(style.fills?.[source.name] ?? style.fill);
  const bright = light === undefined ? null : new THREE.Color(light);
  const pairs = (palette ?? []).map(([seen, paint]) => [
    [(seen >> 16) & 255, (seen >> 8) & 255, seen & 255],
    new THREE.Color(paint),
  ]);
  const tone = ([r, g, b]) => {
    if (!pairs.length) return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > threshold ? bright : dark;
    let best = pairs[0][1];
    let nearest = Infinity;
    for (const [[sr, sg, sb], paint] of pairs) {
      const d = (r - sr) ** 2 + (g - sg) ** 2 + (b - sb) ** 2;
      if (d < nearest) {
        nearest = d;
        best = paint;
      }
    }
    return best;
  };

  const geometry = perVertex || !mesh.geometry.index ? mesh.geometry : mesh.geometry.toNonIndexed();
  const uv = geometry.attributes.uv;
  const colors = new Float32Array(geometry.attributes.position.count * 3);
  if (perVertex) {
    // Each triangle is read at its middle, as in the default, and each vertex takes the
    // tone most of its triangles have: read at the vertex itself, the corners of a
    // patch land on its border, which is often a lighter edge than the patch.
    const index = geometry.index;
    const votes = Array.from({ length: uv.count }, () => new Map());
    for (let t = 0; t < index.count; t += 3) {
      const [a, b, c] = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
      const colour = tone(at((uv.getX(a) + uv.getX(b) + uv.getX(c)) / 3, (uv.getY(a) + uv.getY(b) + uv.getY(c)) / 3));
      for (const v of [a, b, c]) votes[v].set(colour, (votes[v].get(colour) ?? 0) + 1);
    }
    votes.forEach((tally, v) => {
      let best = dark;
      let most = 0;
      for (const [colour, count] of tally) {
        if (count > most) {
          most = count;
          best = colour;
        }
      }
      best.toArray(colors, v * 3);
    });
  } else if (facets) {
    facetsOf(geometry).forEach((triangles) => {
      // The facet's average colour: each triangle read at its middle and halfway to each
      // corner, weighted by its area.
      const sum = [0, 0, 0];
      let weight = 0;
      for (const t of triangles) {
        const i = t * 3;
        const area = triangleArea(geometry.attributes.position, i);
        const cu = (uv.getX(i) + uv.getX(i + 1) + uv.getX(i + 2)) / 3;
        const cv = (uv.getY(i) + uv.getY(i + 1) + uv.getY(i + 2)) / 3;
        const points = [[cu, cv], ...[0, 1, 2].map((k) => [(cu + uv.getX(i + k)) / 2, (cv + uv.getY(i + k)) / 2])];
        for (const [u, v] of points) {
          at(u, v).forEach((c, n) => (sum[n] += c * area));
          weight += area;
        }
      }
      const colour = tone(sum.map((c) => c / (weight || 1)));
      for (const t of triangles) for (let k = t * 3; k < t * 3 + 3; k++) colour.toArray(colors, k * 3);
    });
  } else {
    const tones = [];
    for (let i = 0; i < uv.count; i += 3) {
      const u = (uv.getX(i) + uv.getX(i + 1) + uv.getX(i + 2)) / 3;
      const v = (uv.getY(i) + uv.getY(i + 1) + uv.getY(i + 2)) / 3;
      tones.push(tone(at(u, v)));
    }
    if (despeckle > 0) {
      const neighbours = neighboursOf(geometry);
      for (let pass = 0; pass < despeckle; pass++) {
        const before = tones.slice();
        tones.forEach((own, t) => {
          const tally = new Map();
          for (const n of neighbours[t]) tally.set(before[n], (tally.get(before[n]) ?? 0) + 1);
          for (const [colour, count] of tally) if (colour !== own && count >= 2) tones[t] = colour;
        });
      }
    }
    tones.forEach((colour, t) => {
      for (let k = t * 3; k < t * 3 + 3; k++) colour.toArray(colors, k * 3);
    });
  }
  // Painted colours are written as they are shown: the paint is not tone mapped, and
  // the colour space conversion happens in the material as for its `color`.
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  if (geometry !== mesh.geometry) {
    mesh.geometry.dispose();
    mesh.geometry = geometry;
  }
}

/** The area of the triangle whose first vertex is `i` in an unindexed `position`. */
function triangleArea(position, i) {
  const a = new THREE.Vector3().fromBufferAttribute(position, i);
  const b = new THREE.Vector3().fromBufferAttribute(position, i + 1);
  const c = new THREE.Vector3().fromBufferAttribute(position, i + 2);
  return b.sub(a).cross(c.sub(a)).length() / 2;
}

/** Each triangle's edge neighbours in an unindexed geometry, matched by position. */
function neighboursOf(geometry) {
  const position = geometry.attributes.position;
  const count = position.count / 3;
  const key = (i) => [position.getX(i), position.getY(i), position.getZ(i)].map((v) => v.toFixed(5)).join(',');
  const edges = new Map();
  const neighbours = Array.from({ length: count }, () => []);
  for (let t = 0; t < count; t++) {
    const keys = [0, 1, 2].map((k) => key(t * 3 + k));
    for (let k = 0; k < 3; k++) {
      const edge = [keys[k], keys[(k + 1) % 3]].sort().join('|');
      const other = edges.get(edge);
      if (other === undefined) edges.set(edge, t);
      else {
        neighbours[t].push(other);
        neighbours[other].push(t);
      }
    }
  }
  return neighbours;
}

/**
 * The flat faces of an unindexed geometry, as lists of triangle numbers: triangles that
 * share an edge (by position) and face the same way are joined.
 */
function facetsOf(geometry) {
  const position = geometry.attributes.position;
  const count = position.count / 3;
  const key = (i) => [position.getX(i), position.getY(i), position.getZ(i)].map((v) => v.toFixed(5)).join(',');
  const normals = [];
  for (let t = 0; t < count; t++) {
    const a = new THREE.Vector3().fromBufferAttribute(position, t * 3);
    const b = new THREE.Vector3().fromBufferAttribute(position, t * 3 + 1);
    const c = new THREE.Vector3().fromBufferAttribute(position, t * 3 + 2);
    normals.push(b.sub(a).cross(c.sub(a)).normalize());
  }
  const parent = Array.from({ length: count }, (_, t) => t);
  const find = (t) => (parent[t] === t ? t : (parent[t] = find(parent[t])));
  const edges = new Map();
  for (let t = 0; t < count; t++) {
    const keys = [0, 1, 2].map((k) => key(t * 3 + k));
    for (let k = 0; k < 3; k++) {
      const edge = [keys[k], keys[(k + 1) % 3]].sort().join('|');
      const other = edges.get(edge);
      if (other === undefined) edges.set(edge, t);
      else if (normals[t].dot(normals[other]) > 0.999) parent[find(t)] = find(other);
    }
  }
  const groups = new Map();
  for (let t = 0; t < count; t++) {
    const root = find(t);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(t);
  }
  return [...groups.values()];
}

/**
 * The paint for a source material's own base colour, from a style's `byColour` pairs
 * `[seen, paint]`: the pair whose `seen` is nearest that colour. For a model whose
 * material names say nothing but whose colours do — the MacBook's forty.
 */
function byColour(pairs, source) {
  if (!pairs?.length || !source?.color) return undefined;
  const [r, g, b] = source.color.clone().convertLinearToSRGB().toArray();
  let best;
  let nearest = Infinity;
  for (const [seen, paint] of pairs) {
    const d = (r - ((seen >> 16) & 255) / 255) ** 2 + (g - ((seen >> 8) & 255) / 255) ** 2 + (b - (seen & 255) / 255) ** 2;
    if (d < nearest) {
      nearest = d;
      best = paint;
    }
  }
  return best;
}

/** `source`'s own colour, lifted toward `INK_FLOOR` where it is darker than that. */
function ownColour(source) {
  const colour = source?.color?.clone() ?? new THREE.Color(0x808080);
  const floor = INK_FLOOR.getHSL({}).l;
  const { l } = colour.getHSL({});
  return l < floor ? colour.lerp(INK_FLOOR, 1 - l / floor) : colour;
}

/** The colour `style` paints `source` in: by name, by its own colour, or the fill. */
export function sketchColour(source, { fill, fills, byColour: pairs, own }) {
  return fills?.[source?.name] ?? byColour(pairs, source) ?? (own ? ownColour(source) : fill);
}

function paint(source, style) {
  const mat = new THREE.MeshBasicMaterial({
    color: sketchColour(source, style),
    toneMapped: false,
    side: source?.side ?? THREE.FrontSide,
  });
  mat.name = source?.name ?? '';
  mat.userData.keepColor = true;
  mat.userData.sketch = true;
  return mat;
}

/**
 * Paints everything under `root` in `style` (an entry of `STYLE`). Safe to run twice: a
 * mesh it has done is marked and skipped.
 *
 * `hide` lists material names whose meshes are left out of the drawing altogether.
 * `minSize`, in the model's own units, drops the pieces of a mesh smaller than that.
 * `together` lists groups of material names that are inked as one part where they sit
 * side by side under one node — no seam between them. For a join that is not a real
 * gap: the display's back plate meets its shell along an edge cut ragged around holes
 * that are no longer drawn, and a seam there traced every notch.
 * `flatten` lists material names whose meshes become one flat quad (`flattenToQuad()`).
 * `byMap` paints the named materials in tones read off their own colour map, for a
 * model whose parts share one material and are told apart only by its map: the office
 * chair's frame is black throughout but for a silver gas lift, the printer one atlas.
 * `{ name: { threshold, light } }` gives `light` where the map is brighter than
 * `threshold` (0–1) and the usual fill elsewhere; `{ name: { palette } }` snaps to the
 * nearest of several (see `toneByMap()`), and `perVertex` keeps the mesh indexed.
 * `{ name: { ..., texel: true } }` snaps the map itself instead, pixel by pixel, and
 * paints with it: for detail smaller than a triangle — Hornet's eyes on her mask, the
 * logo on the Blender mug — which a read per face would lose (`texelMap()`).
 * `keepScreen: false` paints a glowing mesh too, for a model whose glow is a small part
 * of one shared material rather than a display: the printer's touch screen.
 * `creasesOnly` inks a fold only where the surface turns abruptly, not where it curves:
 * for small turned shapes (chess pieces), whose curve near the rim turns as fast on
 * screen as a crease and would be traced with a second outline inside the first.
 * `sizeEach` measures each mesh on its own for the pen's weight (see `sketchOutline.js`)
 * rather than the whole of `root`: for a set of separate small things on something
 * large, such as the chess pieces on their board.
 * `inkFull` is the on-screen radius (CSS pixels) at which the object gets the full line,
 * in place of `FULL_INK_PX`: for a figure with much more detail than a simple prop
 * (Hornet), which should fall back to a finer pen and its outline alone sooner.
 * `keepMaps` lists material names drawn with their own colour map, flat and unlit, for a
 * surface whose picture is what it is and would be lost snapped to a few tones: the
 * certificates on the wall, the keycaps' legends, the remote's markings, the sticky
 * notes' handwriting.
 */
export function sketchObject(root, style, options = {}) {
  // Outside the sketch look (`look.js`) the same call draws the Paralives look instead.
  if (currentLook() !== 'sketch') return styleObject(root, style, options);
  const { hide = [], minSize = 0, together = [], flatten = [], creasesOnly = false, byMap = {}, keepScreen = true, sizeEach = false, inkFull, keepMaps = [] } = options;
  root.updateMatrixWorld(true);
  const shared = new Map();
  const partOf = (mesh) => {
    const group = together.findIndex((names) => names.includes(mesh.material?.name));
    if (group < 0) return ++parts;
    const key = `${mesh.parent?.uuid}:${group}`;
    if (!shared.has(key)) shared.set(key, ++parts);
    return shared.get(key);
  };

  // The object the ink's weight is measured by (see `sketchOutline.js`).
  root.userData.inkRoot = true;
  const screen = keepScreen ? screenOf(root) : null;
  const meshes = [];
  root.traverse((node) => {
    if (!node.isMesh || node.userData.sketch || node.userData.overlay || node === screen) return;
    meshes.push(node);
  });

  const paints = new Map();
  const trimmed = new WeakSet();
  for (const mesh of meshes) {
    mesh.userData.sketch = true;
    const sources = materialsOf(mesh);
    // Glass all but invisible (the display's cover glass is 3% opaque) would be painted
    // as a solid sheet over what it covers, so it is left out rather than painted.
    const glass = sources.every((source) => source?.transparent && source.opacity < GLASS_OPACITY);
    if (glass || sources.some((source) => hide.includes(source?.name))) {
      mesh.visible = false;
      continue;
    }
    if (sources.some((source) => flatten.includes(source?.name))) flattenToQuad(mesh);
    else if (minSize > 0 && !trimmed.has(mesh.geometry)) {
      trimmed.add(mesh.geometry);
      dropSmallParts(mesh.geometry, minSize);
    }
    const toned = !Array.isArray(mesh.material) && byMap[sources[0]?.name] && (sources[0].map ?? sources[0].emissiveMap)?.image;
    const texel = toned && byMap[sources[0].name].texel;
    if (toned && !texel) toneByMap(mesh, sources[0], byMap[sources[0].name], style);
    const paintsOf = sources.map((source) => {
      if (!paints.has(source)) {
        const mat = paint(source, style);
        if (keepMaps.includes(source?.name) && source.map) {
          // The picture times the material's own colour, as it was drawn before: white
          // for a print, the note's yellow under its handwriting.
          mat.color.copy(source.color ?? new THREE.Color(0xffffff));
          mat.map = source.map;
          mat.transparent = source.transparent;
          mat.alphaTest = source.alphaTest;
        } else if (texel) {
          mat.color.set(0xffffff);
          mat.map = texelMap(source, byMap[source.name], style);
        } else if (toned) {
          mat.color.set(0xffffff);
          mat.vertexColors = true;
        }
        paints.set(source, mat);
      }
      return paints.get(source);
    });
    mesh.material = Array.isArray(mesh.material) ? paintsOf : paintsOf[0];
    // Kept on layer 0 too, so raycasts (clicks, the résumé's picking) still find it.
    mesh.layers.enable(SKETCH_LAYER);
    mesh.userData.sketchPart = partOf(mesh);
    // A geometry made of several runs (`chess/simplify.js`) inks each as a part of its
    // own, numbered on from this one: the ids after it are kept back for them.
    if (mesh.geometry.userData.runs > 1) parts += mesh.geometry.userData.runs - 1;
    mesh.userData.sketchCreases = creasesOnly;
    // What the pen's weight is measured by: one object, one weight (the nearest root
    // marked below), unless asked otherwise. Flags only — a clone copies userData as
    // JSON, and a reference back up the tree would never finish serialising.
    if (sizeEach) mesh.userData.inkEach = true;
    if (inkFull) mesh.userData.inkFull = inkFull;
    // Flat paint takes no shadow: one would only print the model's facets on it.
    mesh.receiveShadow = false;
  }
}
