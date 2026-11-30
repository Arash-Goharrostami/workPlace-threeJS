import * as THREE from 'three';
import { replaceDesks } from './replaceDesks.js';
import { replaceChair } from './replaceChair.js';
import { loadGLB, prefetchGLB } from './gltfLoader.js';
import { materialsOf } from './materials.js';
import { darkenScene } from './darkenScene.js';
import { mergeStatic } from './mergeStatic.js';
import { extendBackWall } from './extendBackWall.js';
import { applyWallMaterials } from './wallMaterials.js';
import { dressSkirting } from './skirting.js';
import { applyFloorMaterial } from './floorMaterial.js';
import { sketchWindow, addRoomShadows, addShadowOverlay, castWallShadows } from './roomSketch.js';
import { currentLook } from './look.js';
import { clearProps } from './clearProps.js';
import { addDeskAccessories } from './deskAccessories.js';
import { addMacbook } from './macbook.js';
import { addScreenbar } from './screenbar.js';
import { addLampLight, aimLamp, shadeAtNight } from './lampLight.js';
import { addScreenbarCable } from './screenbarCable.js';
import { addStickyNotes } from './stickyNotes.js';
import { addProDisplay, addSideDisplay } from './proDisplay.js';
import { addHomePodMini } from './homePodMini.js';
import { addHomePodCable } from './homePodCable.js';
import { addPrinter } from './printer.js';
import { addPaperTablet } from './paperTablet.js';
import { addBooks } from './books.js';
import { addBooksSet } from './booksSet.js';
import { addFigurines } from './figurines.js';
import { addBlenderMug } from './blenderMug.js';
import { addFilamentSpools } from './filamentSpools.js';
import { addPrinterCable } from './printerCable.js';
import { addChargerCables } from './chargerCables.js';
import { addDeskApple } from './deskApple.js';
import { addBlind } from './blind.js';
import { addGuitar } from './guitar.js';
import { addCarpet } from './carpet.js';
import { addMacProCable } from './macProCable.js';
import { addMacbookUsbCable } from './macbookUsbCable.js';
import { addDisplayCables } from './displayCables.js';
import { addDeskMat } from './deskMat.js';
import { addPeripherals } from './peripherals.js';
import { addMouseArea } from './mouseArea.js';
import { addWallOutlet } from './wallOutlet.js';
import { addWallFrames } from './wallFrames.js';
import { addWallLamp } from './wallLamp.js';
import { addWallStory } from './wallStory.js';
import { addMacPro } from './macPro.js';
import { addPowerStrips } from './powerStrips.js';
import { addCableHolders } from './cableHolders.js';
import { addScreenbarRemote } from './screenbarRemote.js';
import { addAirPodsMax } from './airpodsMax.js';
import { addRubiksCube } from './rubiksCube.js';
import { addChessSet, MODEL_URL as CHESS_SET_URL } from './chessSet.js';
import { addCandle, MODEL_URL as CANDLE_URL } from './candle.js';
import { addSolderingKit, MODEL_URL as SOLDERING_KIT_URL } from './solderingKit.js';
import { addFloorSocket } from './floorSocket.js';
import { applyHomeView } from './homeView.js';
import { preloadAudio } from './preload.js';
import { STARTUP_URL } from './overlay.js';
import { CLIP_URL as TYPING_URL } from './typingPrompt.js';
import { CLIP_URL as PRINTER_URL } from './printerSound.js';
import { MODEL_URL as DESK_URL } from './replaceDesks.js';
import { MODEL_URL as CHAIR_URL } from './replaceChair.js';
import { MODEL_URL as MACBOOK_URL } from './macbook.js';
import { MODEL_URL as DISPLAY_URL } from './proDisplay.js';
import { MODEL_URL as USB_CABLE_URL } from './usbCable.js';
import { MODEL_URL as MAINS_CABLE_URL } from './mainsCable.js';
import { MODEL_URL as SCREENBAR_URL } from './screenbar.js';
import { MODEL_URL as STICKY_NOTES_URL } from './stickyNotes.js';
import { MODEL_URL as PRINTER_MODEL_URL } from './printer.js';
import { MODEL_URL as PAPER_TABLET_URL } from './paperTablet.js';
import { MODEL_URL as BOOKS_URL } from './books.js';
import { MODEL_URL as BOOKS_SET_URL } from './booksSet.js';
import { FIGURES } from './figurines.js';
import { MODEL_URL as MUG_URL } from './blenderMug.js';
import { MODEL_URL as FILAMENT_SPOOLS_URL } from './filamentSpools.js';
import { MODELS as APPLE_MODELS } from './deskApple.js';
import { MODEL_URL as SCREENBAR_REMOTE_URL } from './screenbarRemote.js';
import { MODEL_URL as AIRPODS_URL } from './airpodsMax.js';
import { KEYBOARD_URL, TRACKPAD_URL } from './peripherals.js';
import { MODEL_URL as MOUSE_URL } from './mouseArea.js';
import { MODEL_URL as MAC_PRO_URL } from './macPro.js';
import { MODEL_URL as CABLE_HOLDER_URL } from './cableHolders.js';
import { MODEL_URL as FLOOR_SOCKET_URL } from './floorSocket.js';
import { MODEL_URL as WALL_OUTLET_URL } from './wallOutlet.js';
import { MODEL_URL as WALL_FRAMES_URL } from './wallFrames.js';
import { MODEL_URL as WALL_LAMP_URL } from './wallLamp.js';
import { MODEL_URL as POWER_STRIP_URL } from './powerStrips.js';
import { MODEL_URL as MAC_PRO_CABLE_URL } from './macProCable.js';
import { MODEL_URL as BLIND_URL } from './blind.js';
import { MODEL_URL as GUITAR_URL } from './guitar.js';
import { addTelescope, MODEL_URL as TELESCOPE_URL } from './telescope.js';
import { MODEL_URL as CARPET_URL } from './carpet.js';

/**
 * The room. Of the source's props only its shell (`walls`, `window`) is drawn; the old
 * chair and tables stay in the file as the anchors `replaceChair()`, `replaceDesks()`
 * and `clearProps()` measure and swap out, and everything else was cut from it:
 *
 *     npm run shrink -- workplace --only walls,window,Chair01_Chair,Table01_ \
 *       --drop-empty --no-textures --prune-attributes
 *
 * 1.38 MB → 57 KB (276 KB before, when the props `clearProps()` throws away on load —
 * a 22 K-triangle lamp among them — were still downloaded). Cutting them leaves the
 * model's bounds as they were, so the room's centring below, and every prop placed in
 * world coordinates against it, is unchanged.
 */
const MODEL_URL = 'models/workplace.glb';

/**
 * Every prop's model, in the order the chain below places them, so their downloads
 * are all under way while the room itself is still coming in (`prefetchGLB`). The
 * chain stays sequential — each prop is put down against the last — but it no longer
 * waits on the network for each one, only on the decode. The URLs are the modules'
 * own constants, so a renamed model still has one place to change. The Rubik's cube
 * is left out (preloaded by index.html for the loading screen, so already cached),
 * as are the `LATER_MODELS`, which are not wanted until the loading screen is gone.
 */
const PROP_MODELS = [
  DESK_URL, MACBOOK_URL, DISPLAY_URL, USB_CABLE_URL, SCREENBAR_URL, STICKY_NOTES_URL,
  PRINTER_MODEL_URL, PAPER_TABLET_URL, BOOKS_URL, BOOKS_SET_URL,
  ...FIGURES.map((figure) => figure.url), MUG_URL, MAINS_CABLE_URL,
  ...Object.values(APPLE_MODELS), SCREENBAR_REMOTE_URL, AIRPODS_URL, KEYBOARD_URL, TRACKPAD_URL,
  MOUSE_URL, MAC_PRO_URL, CABLE_HOLDER_URL, FLOOR_SOCKET_URL, WALL_OUTLET_URL, WALL_FRAMES_URL,
  WALL_LAMP_URL, POWER_STRIP_URL, MAC_PRO_CABLE_URL, BLIND_URL, GUITAR_URL, CARPET_URL, CHESS_SET_URL,
  CANDLE_URL, SOLDERING_KIT_URL,
];

/**
 * The props placed after the loading screen has gone (see `placeLater`): about 0.8 MB
 * that nothing else in the room is placed against, nothing clicks and the resume never
 * frames — the office chair, the filament spools on the floor and the telescope in the
 * corner. Kept
 * out of `PROP_MODELS` so their bytes do not compete with the props the screen waits on.
 */
const LATER_MODELS = [CHAIR_URL, FILAMENT_SPOOLS_URL, TELESCOPE_URL];

/**
 * Loads the converted Workplace model, recenters it on the origin and frames
 * the camera to its bounds. Progress and failures are reported through `ui`.
 */
/**
 * The props, in the order the chain below places them — one name per `place()` call,
 * so the list's length is the count the loading screen shows. The HomePod cable is
 * placed once per speaker, hence twice here. A `place()` with a name not on the list
 * warns, so the two cannot drift apart silently.
 */
const OBJECTS = [
  'desk',
  'laptop',
  'display',
  'homepod cable',
  'homepod cable',
  'screenbar',
  'screenbar cable',
  'sticky notes',
  'printer',
  'paper tablet',
  'books',
  'book set',
  'figurines',
  'mug',
  'printer cable',
  'charger cables',
  'side display',
  'apple gear',
  'screenbar remote',
  'airpods max',
  'rubiks cube',
  'chess set',
  'candle',
  'soldering kit',
  'peripherals',
  'mouse',
  'mac pro',
  'cable holders',
  'floor socket',
  'wall outlet',
  'wall frames',
  'wall lamp',
  'wall story',
  'power strips',
  'mac pro cable',
  'usb-c cable',
  'display cables',
  'blind',
  'guitar',
  'carpet',
];

export function loadModel({ scene, camera, controls, environment, ui }) {
  // One tally for the room and the opening's sounds: the bar counts every byte of both,
  // and the loading screen stays until all are in — so the first key struck and the
  // printer's first turn are heard on time (see `preload.js`).
  const tally = { model: [0, 0], audio: [0, 0] };
  const report = () => {
    const loaded = tally.model[0] + tally.audio[0];
    const total = tally.model[1] + tally.audio[1];
    ui.progress(total ? loaded / total : 0, loaded, total);
  };
  // The room's props, counted as they land: the bar is theirs once the bytes are in.
  let placed = 0;
  const place = async (name, promise) => {
    if (!OBJECTS.includes(name)) console.warn(`[objects] '${name}' is not in OBJECTS`);
    ui.objects(placed, OBJECTS.length, name);
    const result = await promise;
    placed += 1;
    ui.objects(placed, OBJECTS.length, name);
    return result;
  };
  const audioReady = preloadAudio([STARTUP_URL, TYPING_URL, PRINTER_URL], (loaded, total) => {
    tally.audio = [loaded, total];
    report();
  });

  prefetchGLB(PROP_MODELS);
  return new Promise((resolve) => {
    loadGLB(MODEL_URL, (event) => {
      if (event.lengthComputable) {
        tally.model = [event.loaded, event.total];
      } else if (event.loaded) {
        // No length to count against: what has come in is all the room can say.
        tally.model = [event.loaded, event.loaded];
      }
      report();
    })
      .then(async (gltf) => {
        const model = gltf.scene;

        model.traverse((node) => {
          if (!node.isMesh) return;
          // The floor is the bottom of the world — it can only cast onto itself. The
          // walls do cast: the key light is above and outside, so they are what shade
          // the room's interior.
          node.castShadow = !isFloor(node);
          node.receiveShadow = true;
          // Blender's glTF export can leave double-sided flags off on thin panels.
          for (const mat of materialsOf(node)) {
            if (mat.map) mat.map.anisotropy = 8;
          }
        });

        // Recenter horizontally and drop the model onto y = 0.
        const raw = new THREE.Box3().setFromObject(model);
        const center = raw.getCenter(new THREE.Vector3());
        model.position.set(-center.x, -raw.min.y, -center.z);
        scene.add(model);
        // Flush the new position through before anything downstream measures the
        // model: setFromObject reads matrixWorld, so a stale one silently yields
        // model-local boxes that later get treated as world-space.
        model.updateMatrixWorld(true);

        const swap = await place('desk', replaceDesks(model).catch((error) => {
          console.warn('[desk swap] failed:', error);
          return null;
        }));
        if (swap) {
          console.info(
            `[desk swap] new desk covers ${(swap.coverage * 100).toFixed(0)}% of the old footprint`
          );
          if (swap.orphans.length) {
            console.warn('[desk swap] no desk under:', swap.orphans.join(', '));
          }
        }

        // The widened desk overhangs the back wall's end; run the wall out to meet it.
        const backWall = swap ? extendBackWall(model, swap.box) : null;

        // After the stretch, so the ink is drawn round the wall's final shape.
        applyWallMaterials(model);
        applyFloorMaterial(model);
        // The window wall's skirting overshoots the wall at both ends; trim it to fit.
        dressSkirting(model, backWall ?? undefined);
        // The window and the skirting filed under it, drawn like the walls; then, in
        // the sketch look only, the props' shadows laid over the painted floor and
        // walls — the Paralives look's surfaces catch real shadows (`look.js`), and its
        // sun comes in from the window's side.
        const win = sketchWindow(model);
        if (currentLook() === 'sketch') addRoomShadows(model);
        else {
          castWallShadows(model);
          if (win) environment.lightFrom(new THREE.Box3().setFromObject(win).getCenter(new THREE.Vector3()));
        }
        // The room now catches its own shadows; the stand-in ground would only show those outside it.
        environment.hideGround();

        const removed = clearProps(model);
        if (removed.length) console.info(`[props] cleared: ${removed.join(', ')}`);

        const accessories = swap ? addDeskAccessories(model, swap.box) : null;
        if (accessories) {
          await place('laptop', addMacbook(model, accessories.stand).catch((error) => {
            console.warn('[macbook] failed to load:', error);
          }));

          const mainDisplay = await place('display', addProDisplay(model, accessories.riser).catch((error) => {
            console.warn('[display] failed to load:', error);
            return null;
          }));

          // A pair, one on each free end of the riser plate either side of the display's
          // foot — so they need the riser, and nothing else. Built in code, so there is
          // nothing to await and nothing to fail on the network.
          const homepods = addHomePodMini(model, accessories.riser);
          // Each lead is authored against its own speaker by name and ends plugged into
          // the back of the display. These do wait: the Type-C plug comes out of the
          // USB-C pack.
          for (const homepod of homepods) {
            await place('homepod cable', addHomePodCable(model, homepod).catch((error) => {
              console.warn('[homepod cable] failed to load:', error);
            }));
          }

          // Hangs off the display's top edge, so it has to wait for it.
          const bar = await place('screenbar', addScreenbar(model, mainDisplay).catch((error) => {
            console.warn('[screenbar] failed to load:', error);
            return null;
          }));

          // At night the bar is the room's light (`lampLight.js`).
          if (bar) {
            try {
              addLampLight(model, bar, swap?.box, environment);
              // The desk's own surfaces catch the lamp's shadows (see `shadeAtNight()`).
              if (swap?.desk) shadeAtNight(swap.desk);
            } catch (error) {
              console.warn('[lamp light] failed:', error);
            }
          }

          // Its lead is measured from the bar, so it follows it.
          await place('screenbar cable', addScreenbarCable(model, bar).catch((error) => {
            console.warn('[screenbar cable] failed to load:', error);
          }));

          // Stuck to the display's bezel, so they only need the display.
          await place('sticky notes', addStickyNotes(model, mainDisplay).catch((error) => {
            console.warn('[sticky notes] failed to load:', error);
          }));
          await place('printer', addPrinter(model, swap.box, accessories.stand).catch((error) => {
            console.warn('[printer] failed to load:', error);
          }));

          // Laid at an authored spot of its own, so it needs nothing but somewhere to lie.
          await place('paper tablet', addPaperTablet(model).catch((error) => {
            console.warn('[paper tablet] failed to load:', error);
          }));

          // Three loose books past the tablet, each at an authored spot of its own.
          await place('books', addBooks(model).catch((error) => {
            console.warn('[books] failed to load:', error);
          }));

          // Six more on the left of the desk, four closed and two open, each a prop of its own.
          await place('book set', addBooksSet(model).catch((error) => {
            console.warn('[book set] failed to load:', error);
          }));

          // Two figurines standing at authored spots of their own; each catches for itself.
          await place('figurines', addFigurines(model));

          // A mug standing on the left of the desk, at an authored spot of its own.
          await place('mug', addBlenderMug(model).catch((error) => {
            console.warn('[blender mug] failed to load:', error);
          }));

          // The lead is authored in world space, but it ends inside the printer, so it
          // goes in after the machine is seated.
          await place('printer cable', addPrinterCable(model).catch((error) => {
            console.warn('[printer cable] failed to load:', error);
          }));

          // Two spare leads left lying on the desk in front of the printer; authored
          // in world space, so they need nothing but somewhere to hang.
          await place('charger cables', addChargerCables(model).catch((error) => {
            console.warn('[charger cables] failed to load:', error);
          }));
          await place('side display', addSideDisplay(model).catch((error) => {
            console.warn('[side display] failed to load:', error);
          }));
          await place('apple gear', addDeskApple(
            model,
            swap.box,
            model.getObjectByName('Pro_Display_XDR')
          ).catch((error) => {
            console.warn('[desk apple] failed to load:', error);
          }));
          await place('screenbar remote', addScreenbarRemote(model).catch((error) => {
            console.warn('[screenbar remote] failed to load:', error);
          }));
          await place('airpods max', addAirPodsMax(model).catch((error) => {
            console.warn('[airpods max] failed to load:', error);
          }));
          // The mirror cube standing on the right of the desk, at an authored spot of its own.
          await place('rubiks cube', addRubiksCube(model).catch((error) => {
            console.warn('[rubiks cube] failed to load:', error);
          }));
          // The chess set beside it, pieces in their opening ranks, at an authored spot.
          await place('chess set', addChessSet(model).catch((error) => {
            console.warn('[chess set] failed to load:', error);
          }));
          // A candle beside the board, lit at night so the board can be seen.
          await place('candle', addCandle(model).catch((error) => {
            console.warn('[candle] failed to load:', error);
          }));
          // A soldering kit on its mat, at an authored spot of its own.
          await place('soldering kit', addSolderingKit(model).catch((error) => {
            console.warn('[soldering kit] failed to load:', error);
          }));
          const mat = addDeskMat(model, swap.desk);
          await place('peripherals', addPeripherals(model, mat).catch((error) => {
            console.warn('[peripherals] failed to load:', error);
          }));
          await place('mouse', addMouseArea(model, swap.desk).catch((error) => {
            console.warn('[mouse] failed to load:', error);
          }));
          // With the keyboard mat and the mouse pad down, the lamp is aimed at them.
          try {
            aimLamp(model);
          } catch (error) {
            console.warn('[lamp light] could not aim:', error);
          }
          await place('mac pro', addMacPro(model, swap.desk, model.getObjectByName('floor')).catch((error) => {
            console.warn('[mac pro] failed to load:', error);
          }));
          await place('cable holders', addCableHolders(model).catch((error) => {
            console.warn('[cable holders] failed to load:', error);
          }));

          await place('floor socket', addFloorSocket(model, swap.box).catch((error) => {
            console.warn('[socket] failed to load:', error);
          }));
        }

        // `extendBackWall` only hands back the wall when it actually stretched it,
        // so fall back to the blank wall by name.
        const outlet = await place('wall outlet', addWallOutlet(
          model,
          backWall ?? model.getObjectByName('wall1'),
          model.getObjectByName('floor')
        ).catch((error) => {
          console.warn('[outlet] failed to load:', error);
          return null;
        }));

        // Hung at an authored spot of its own, so it needs nothing but somewhere to hang.
        const frames = await place('wall frames', addWallFrames(model).catch((error) => {
          console.warn('[wall frames] failed to load:', error);
          return null;
        }));

        // Over the frames, on the same blank wall the outlet is set against.
        await place('wall lamp', addWallLamp(
          model,
          backWall ?? model.getObjectByName('wall1'),
          frames
        ).catch((error) => {
          console.warn('[wall lamp] failed to load:', error);
        }));

        // The site's story, on the back wall's outer face. Drawn, not loaded.
        await place('wall story', Promise.resolve().then(() => addWallStory(model)).catch((error) => {
          console.warn('[wall story] failed:', error);
        }));

        await place('power strips', addPowerStrips(model, model.getObjectByName('floor'), outlet).catch((error) => {
          console.warn('[power strips] failed to load:', error);
        }));

        // Its own route and both its ends are authored in world space, so unlike the
        // strips it needs nothing but somewhere to hang.
        await place('mac pro cable', addMacProCable(model).catch((error) => {
          console.warn('[mac pro cable] failed to load:', error);
        }));

        // Both ends are props of their own, so it goes in after the laptop and tower.
        if (swap) {
          await place('usb-c cable', addMacbookUsbCable(model).catch((error) => {
            console.warn('[macbook usb-c] failed to load:', error);
          }));

          // The display's own two leads: they need the outlet as well as the desk's
          // props, so they wait until everything they hang off is in.
          await place('display cables', addDisplayCables(model).catch((error) => {
            console.warn('[display cables] failed to load:', error);
          }));
        }

        // Depends on the window alone, so it runs whether or not the desk swap landed.
        await place('blind', addBlind(model).catch((error) => {
          console.warn('[blind] failed to load:', error);
        }));

        if (swap) {
          await place('guitar', addGuitar(model, swap.box, model.getObjectByName('floor')).catch((error) => {
            console.warn('[guitar] failed to load:', error);
          }));
        }

        // Laid off the *original* chair, before the swap: the rug is placed from the
        // chair's own box, so reading the replacement instead would drag it to a
        // different spot on the floor.
        const carpet = await place('carpet', addCarpet(
          model,
          model.getObjectByName('Chair01_Chair'),
          model.getObjectByName('floor'),
          swap?.desk
        ).catch((error) => {
          console.warn('[carpet] failed to load:', error);
          return null;
        }));
        // The rug is flat paint, which shows no shadow: it gets the room's own overlay.
        if (carpet && currentLook() === 'sketch') addShadowOverlay(carpet);

        darkenScene(model);

        // The props nothing touches once placed go from one draw call per part to one
        // per material — see `mergeStatic.js` for which, and why only those.
        const merge = mergeStatic(model);
        console.info(
          `[merge] ${merge.props} props: ${merge.before} meshes → ${merge.after}`
        );

        // Recomputed after the swap so the auto-fit and light rig see the new desk.
        const box = new THREE.Box3().setFromObject(model);
        environment.fitToBounds(box);
        frameCamera(box, camera, controls);

        // The room is in; the bar closes on the sounds, if they are still coming.
        tally.model = [tally.model[1], tally.model[1]];
        await audioReady;
        ui.objects(OBJECTS.length, OBJECTS.length);
        ui.hide();
        resolve(model);

        placeLater({ model, swap, carpet, environment });
      })
      .catch((error) => {
        ui.error(`Could not load ${MODEL_URL}. ${error?.message ?? error}`);
        resolve(null);
      });
  });
}

/**
 * Places the `LATER_MODELS` once the room is up, each the moment its model is in, and
 * gives every one what the room got before the loading screen closed: the darkening
 * pass and a fresh shadow map. Their downloads start only now, so they are not paid
 * for by the loading screen.
 *
 * The chair keeps the room's own low-poly chair standing in until it is ready (see
 * `replaceChair.js`), so the seat is never empty. It is measured off the guitar, which
 * the chain has already placed.
 */
function placeLater({ model, swap, carpet, environment }) {
  prefetchGLB(LATER_MODELS);
  const guitar = model.getObjectByName('Guitar_on_stand');
  const settle = (prop) => {
    if (!prop) return;
    darkenScene(prop);
    // A later prop on the merge list arrives after the room-wide pass ran.
    mergeStatic(prop);
    environment.refreshShadows();
  };

  replaceChair(model, swap?.box, carpet, guitar).then(settle, (error) => {
    console.warn('[chair swap] failed:', error);
  });
  addFilamentSpools(model).then(settle, (error) => {
    console.warn('[filament spools] failed to load:', error);
  });
  // The telescope in the corner by the window, at an authored spot of its own.
  addTelescope(model).then(settle, (error) => {
    console.warn('[telescope] failed to load:', error);
  });
}

/** Whether a mesh belongs to the room's floor, which never needs to cast. */
function isFloor(node) {
  for (let o = node; o; o = o.parent) {
    if (o.name === 'floor') return true;
  }
  return false;
}

/** Places the camera at the room's home view, and sets how far orbiting may zoom. */
function frameCamera(box, camera, controls) {
  const { distance, radius } = applyHomeView(box, camera, controls);
  controls.minDistance = radius * 0.1;
  controls.maxDistance = distance * 6;
  controls.update();
}
