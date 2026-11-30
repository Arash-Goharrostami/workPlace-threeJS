import * as THREE from 'three';
import { loadDisplay, turnPanelPortrait } from '../proDisplay.js';
import { loadChessSet } from '../chessSet.js';
import { loadCandle } from '../candle.js';
import { loadSolderingKit } from '../solderingKit.js';
import { loadTelescope } from '../telescope.js';
import { buildIphone15Pro } from '../iphone15Pro.js';
import { loadChair } from '../replaceChair.js';
import { loadMacPro } from '../macPro.js';
import { loadPrinter } from '../printer.js';
import { loadGuitar } from '../guitar.js';
import { loadMacbook } from '../macbook.js';
import { loadAirPodsMax } from '../airpodsMax.js';
import { loadScreenbar } from '../screenbar.js';
import { loadIpad, loadPencil, loadWatch } from '../deskApple.js';
import { addPaperTablet } from '../paperTablet.js';
import { addBooks } from '../books.js';
import { addBooksSet } from '../booksSet.js';
import { addFilamentSpools } from '../filamentSpools.js';
import { addFloorSocket } from '../floorSocket.js';
import { loadGLB } from '../gltfLoader.js';
import { clearProps } from '../clearProps.js';
import { applyWallMaterials } from '../wallMaterials.js';
import { applyFloorMaterial } from '../floorMaterial.js';
import { dressSkirting } from '../skirting.js';
import { sketchWindow, addRoomShadows, castWallShadows } from '../roomSketch.js';
import { addBlind } from '../blind.js';
import { replaceDesks } from '../replaceDesks.js';
import { addDeskAccessories } from '../deskAccessories.js';
import { addDeskMat } from '../deskMat.js';
import { addRubiksCube } from '../rubiksCube.js';
import { addFigurines } from '../figurines.js';
import { addBlenderMug } from '../blenderMug.js';
import { addPeripherals } from '../peripherals.js';
import { addMouseArea } from '../mouseArea.js';
import { buildFeltMat } from '../deskMat.js';
import { addWallOutlet } from '../wallOutlet.js';
import { addPowerStrips } from '../powerStrips.js';
import { addCableHolders } from '../cableHolders.js';
import { addScreenbarRemote } from '../screenbarRemote.js';
import { addWallFrames } from '../wallFrames.js';
import { addWallLamp } from '../wallLamp.js';
import { addStickyNotes } from '../stickyNotes.js';
import { addCarpet } from '../carpet.js';
import { buildHomePodMini } from '../homePodMini.js';
import { buildRecipeBoard } from './recipeBoard.js';
import { currentLook } from '../look.js';

/**
 * What the lab (`lab.html`) can show, one at a time. Each entry builds its object under
 * `parent` the way the room does, minus the room: no riser to stand on, no hand-set
 * placement. The lab centres and frames whatever comes back.
 *
 * A prop that is being moved to the Paralives look (`docs/paralivesTheme.md`) gets its
 * entry here first, so its look is worked out on its own, beside the sketch look it
 * replaces ("Compare looks"), before it goes into the room.
 */
export const OBJECTS = [
  {
    id: 'display',
    label: 'Pro Display XDR',
    load: (parent) => loadDisplay(parent, 'Pro_Display_XDR'),
  },
  {
    id: 'displayPortrait',
    label: 'Pro Display XDR (portrait)',
    async load(parent) {
      const display = await loadDisplay(parent, 'Pro_Display_XDR_2');
      turnPanelPortrait(display);
      return display;
    },
  },
  {
    id: 'chess',
    label: 'Chess set',
    load: (parent) => loadChessSet(parent),
  },
  {
    id: 'candle',
    label: 'Candle',
    load: (parent) => loadCandle(parent),
  },
  {
    id: 'solderingKit',
    label: 'Soldering kit',
    load: (parent) => loadSolderingKit(parent),
  },
  {
    id: 'telescope',
    label: 'Telescope',
    load: (parent) => loadTelescope(parent),
  },
  {
    id: 'iphone',
    label: 'iPhone 15 Pro Max',
    async load(parent) {
      // Built in metres; the room's centimetres, as `deskApple.js` scales it.
      const phone = await buildIphone15Pro();
      phone.scale.setScalar(100);
      parent.add(phone);
      return phone;
    },
  },
  {
    id: 'chair',
    label: 'Office chair',
    async load(parent) {
      // At its height in the room, 115 cm, as `replaceChair()` scales it.
      const chair = await loadChair();
      parent.add(chair);
      chair.updateMatrixWorld(true);
      const height = new THREE.Box3().setFromObject(chair, true).getSize(new THREE.Vector3()).y;
      chair.scale.setScalar(115 / height);
      return chair;
    },
  },
  {
    id: 'macPro',
    label: 'Mac Pro',
    // Authored at true size in centimetres, as the room has it.
    load: (parent) => loadMacPro(),
  },
  {
    id: 'printer',
    label: '3D printer',
    load: () => loadPrinter(),
  },
  {
    id: 'guitar',
    label: 'Guitar on stand',
    load: () => loadGuitar(),
  },
  {
    id: 'macbook',
    label: 'MacBook Pro 16',
    load: () => loadMacbook(),
  },
  {
    id: 'airpods',
    label: 'AirPods Max',
    async load() {
      // Fitted to a real pair's width, as `addAirPodsMax()` does.
      const pair = await loadAirPodsMax();
      const size = new THREE.Box3().setFromObject(pair).getSize(new THREE.Vector3());
      pair.scale.setScalar(16.84 / Math.max(size.x, size.z));
      return pair;
    },
  },
  {
    id: 'screenbar',
    label: 'BenQ ScreenBar',
    load: () => loadScreenbar(),
  },
  {
    id: 'ipad',
    label: 'iPad Pro',
    load: () => loadIpad(),
  },
  {
    id: 'pencil',
    label: 'Apple Pencil',
    load: () => loadPencil(),
  },
  {
    id: 'watch',
    label: 'Apple Watch SE',
    load: () => loadWatch(),
  },
  // The props below stand where the room puts them, at its own world coordinates, so
  // their entries return nothing and the lab frames the whole stage around them.
  {
    id: 'paperTablet',
    label: 'Paper tablet',
    async load(parent) {
      await addPaperTablet(parent);
    },
  },
  {
    id: 'books',
    label: 'Books',
    async load(parent) {
      await addBooks(parent);
    },
  },
  {
    id: 'booksSet',
    label: 'Book set',
    async load(parent) {
      await addBooksSet(parent);
    },
  },
  {
    id: 'spools',
    label: 'Filament spools',
    async load(parent) {
      await addFilamentSpools(parent);
    },
  },
  {
    id: 'floorSocket',
    label: 'Floor socket',
    async load(parent) {
      // Sunk into a desk top at y = 0, the way the room sinks it into the real one.
      const desk = new THREE.Box3(new THREE.Vector3(-50, -5, -50), new THREE.Vector3(50, 0, 50));
      return addFloorSocket(parent, desk);
    },
  },
  {
    id: 'room',
    label: 'Room shell',
    async load(parent) {
      // The room as `loadModel.js` dresses it, minus the desk swap and the props: the
      // walls, floor, window and blind.
      const room = (await loadGLB('models/workplace.glb')).scene;
      parent.add(room);
      room.updateMatrixWorld(true);
      clearProps(room);
      for (const name of ['Chair01_Chair', 'Table01_Desk01', 'Table01_Table01']) {
        room.getObjectByName(name)?.removeFromParent();
      }
      applyWallMaterials(room);
      applyFloorMaterial(room);
      dressSkirting(room);
      // As `loadModel.js` does: the drawn shadows are the sketch look's only.
      sketchWindow(room);
      if (currentLook() === 'sketch') addRoomShadows(room);
      else castWallShadows(room);
      await addBlind(room);
      return room;
    },
  },
  {
    id: 'desk',
    label: 'Desk',
    async load(parent) {
      // The desk as the room swaps it in — it is fitted to the old desks' footprint, so
      // the room is loaded for that and taken away after: the desk, its riser and
      // laptop stand, and the keyboard's mat are what is left.
      const room = (await loadGLB('models/workplace.glb')).scene;
      parent.add(room);
      room.updateMatrixWorld(true);
      // Swapped before the props are cleared, as in the room: the old desks are what
      // the new one is fitted to, and `clearProps()` takes them away.
      const swap = await replaceDesks(room);
      clearProps(room);
      if (!swap) return room;
      addDeskAccessories(room, swap.box);
      addDeskMat(room, swap.desk);
      for (const name of ['walls', 'window', 'Chair01_Chair']) {
        room.getObjectByName(name)?.removeFromParent();
      }
      return room;
    },
  },
  {
    id: 'cube',
    label: "Rubik's cube",
    load: (parent) => addRubiksCube(parent),
  },
  {
    id: 'figurines',
    label: 'Figurines (Hornet, Knight)',
    async load(parent) {
      await addFigurines(parent);
    },
  },
  {
    id: 'mug',
    label: 'Blender mug',
    load: (parent) => addBlenderMug(parent),
  },
  {
    id: 'peripherals',
    label: 'Magic Keyboard and Trackpad',
    async load(parent) {
      const mat = buildFeltMat(0.9, 0.35);
      mat.scale.setScalar(100);
      parent.add(mat);
      await addPeripherals(parent, mat);
    },
  },
  {
    id: 'mouse',
    label: 'Magic Mouse on its pad',
    // The pad is laid off the desk's box; a stand-in slab, never drawn, gives it one.
    load: (parent) => addMouseArea(parent, stand(160, 2, 80, -60)),
  },
  {
    id: 'homepod',
    label: 'HomePod mini',
    load(parent) {
      const speaker = buildHomePodMini();
      parent.add(speaker);
      return speaker;
    },
  },
  {
    id: 'outlet',
    label: 'Wall outlet and power strips',
    async load(parent) {
      // The outlet is set off a wall and a floor, and the strips off the outlet: stand-ins
      // for both, never drawn, where the room's would be.
      const floor = stand(400, 2, 400, 0, -1);
      const outlet = await addWallOutlet(parent, stand(400, 300, 10, -140, 150), floor);
      if (outlet) await addPowerStrips(parent, floor, outlet);
    },
  },
  {
    id: 'cableHolders',
    label: 'Cable combs',
    load: (parent) => addCableHolders(parent),
  },
  {
    id: 'remote',
    label: 'ScreenBar remote',
    load: (parent) => addScreenbarRemote(parent),
  },
  {
    id: 'frames',
    label: 'Wall frames',
    load: (parent) => addWallFrames(parent),
  },
  {
    id: 'wallLamp',
    label: 'Wall lamp',
    // Hung on a stand-in wall, never drawn, where the room's back wall would be.
    load: (parent) => addWallLamp(parent, stand(400, 300, 10, -140, 150)),
  },
  {
    id: 'stickyNotes',
    label: 'Sticky notes (on the XDR)',
    async load(parent) {
      const display = await loadDisplay(parent, 'Pro_Display_XDR');
      await addStickyNotes(parent, display);
      return display;
    },
  },
  {
    id: 'carpet',
    label: 'Rug',
    // Laid off the chair and the desk's front edge: stand-ins for those and the floor.
    load: (parent) => addCarpet(parent, stand(60, 100, 60, 0, 50), stand(600, 2, 600, 0, -1), stand(200, 75, 80, -80, 37)),
  },
  {
    id: 'recipes',
    label: 'Material recipes',
    load: (parent) => buildRecipeBoard(parent),
  },
];

/**
 * A slab `w` × `h` × `d` (cm) at `z`, its middle at height `y`, that is never drawn: a
 * stand-in for the room part a prop is measured off (a desk, a wall, a floor).
 */
function stand(w, h, d, z = 0, y = 0) {
  const slab = new THREE.Mesh(new THREE.BoxGeometry(w, h, d));
  slab.position.set(0, y, z);
  slab.updateMatrixWorld(true);
  return slab;
}
