import { createCubeGame } from '../cubeGame.js';
import { buildAnchors, reframeAnchors, SECTION_ORDER } from './anchors.js';
import { guitarView, setupGuitarPlay } from '../guitarPlay.js';
import { dropIn, jiggle, SPRING_OVER } from '../droplet.js';
import { setupFlight, FLIGHT_MS } from './flight.js';
import { setupPicking } from './picking.js';
import { setupPanels } from './panels.js';
import { setupScreens } from './screen.js';
import { setupWallFrames } from './wallFrameFocus.js';
import { setupPhoneApps } from './phoneApps.js';
import { setupSheetPrompt } from './sheetPrompt.js';
import { setupChess } from '../chess/game.js';
import { PROFILE, SECTIONS } from './content.js';
import { currentTheme, onThemeChange, toggleTheme } from '../theme.js';
import { setSoundMuted, soundMuted } from '../sound.js';
import { createHoverGlow } from '../hoverGlow.js';
import { uiPop } from '../uiSound.js';
import { markSeen, onSeen } from '../seen.js';

/**
 * Résumé mode: the room read as a CV.
 *
 * Nine props stand in for the nine sections (see `anchors.js`). Hovering one lifts it
 * out of the room and names it in the HUD; clicking it — or a dock button — flies the
 * camera to it and slides the section in beside it. Escape or the back button returns
 * to the full room.
 *
 * Nothing is drawn over or round the props themselves. The room is the interface: a
 * prop that can be read turns the pointer to a hand and is named in the HUD. (It used
 * to be rimmed in blue as well; that rim was dropped for the sketch theme, whose ink
 * outlines already part every prop from the room.)
 *
 * This module owns only the sequencing between those parts. Each of them is
 * independent and knows nothing about the others:
 *
 *   anchors  → which prop is which section, and how to look at it
 *   flight   → moving the camera there and back
 *   picking  → hover and click on the props themselves
 *   panels   → the sidebar's markup and its open/close wiring
 *   screen   → the sections that are read off their own prop instead
 *   frames   → the section that is read as pictures on a wall
 *   phone    → the section whose prop's own app icons are the links
 */

/**
 * Whether a section is read in the sidebar at all. Two kinds are not: one painted onto
 * a prop's own screen, and one that *is* a prop — the wall frames, whose pictures are the
 * content, and the iPhone, whose app icons are. Both fill the viewport instead of sharing
 * it with a panel.
 */
const hasPanel = (section) => Boolean(section) && !section.screen && !section.onProp;

/**
 * Canvas pixels scrolled per wheel unit. The page is laid out at 1600 px down, so this
 * is about a fifth of a panel per notch — a read, not a jump.
 */
const SCROLL_RATE = 1.6;

/** …and a finger's, in canvas pixels per screen pixel dragged; past `TOUCH_SLOP` it is a scroll. */
const TOUCH_RATE = 2.4;
const TOUCH_SLOP = 6;

/** Matches the breakpoint where `index.html` turns the sidebar into a bottom sheet. */
const SHEET = window.matchMedia('(max-width: 760px)');
/** Honoured by the idle pan (see `idleOrbit.js`) and the dock icons' own wobble. */
const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)');

export function setupResume({ scene, camera, renderer, controls, model, onSound, onFocus, idleMs, guitarSound, props }) {
  const canvas = renderer.domElement;
  const anchors = buildAnchors(model, camera);
  if (!Object.keys(anchors).length) {
    console.warn('[resume] no props resolved — leaving the room as a plain viewer');
    return { update() {}, intro() {}, reframe() {}, isFlying: () => false, isBusy: () => false, lockZoomOut() {}, pokeIdle() {}, blurb: { dismiss() {}, reopen() {} } };
  }

  const introEl = document.getElementById('intro');
  // On a phone the blurb is a drawn card that opens from its corner when the intro
  // starts (see `enterBlurb`); unseen until then. On a desktop it is plain text.
  const introText = SHEET.matches ? document.getElementById('intro-text') : null;
  if (introText) introText.style.opacity = '0';
  // The watch beside the phone: it wakes with the time whenever Contact opens.
  const watchFace = model.getObjectByName('Apple_Watch_SE')?.userData.face ?? null;
  const dockEl = document.getElementById('dock');
  // The phone's way out of a section (see `#back-btn` in index.html): the same step
  // back a tap off the prop takes, so the two can never disagree.
  const backBtn = document.getElementById('back-btn');
  backBtn.innerHTML = ICONS.back;
  backBtn.addEventListener('click', () => dismiss());

  // Only the sections whose prop actually made it into the scene get a panel or a
  // dock button — an anchor `buildAnchors` dropped has nothing to fly to.
  const live = SECTION_ORDER.filter((key) => anchors[key]);

  const panels = setupPanels({
    order: live,
    container: document.getElementById('panels'),
    onOpen: (key) => open(key),
    // Escape steps back like a click off the prop: a focused print to its wall first.
    onClose: () => dismiss(),
  });

  // The view button: from the desk up to the wide shot, where the orbit runs free all
  // the way round, and from there back down to the desk. Same guard as `onMiss`: not
  // over a section, and not mid-flight.
  const dock = buildDock(dockEl, live, anchors, onSound, () => {
    if (openKey || flight.flying) return;
    if (flight.wideView) flight.to(null, 0);
    else flight.toWide();
  });
  // Every drawn button wobbles under the finger, as if pressed into the page, and gives
  // a soft pop (`uiSound.js`).
  for (const surface of [dockEl, document.getElementById('menu'), backBtn]) {
    surface?.addEventListener('pointerdown', (event) => {
      const button = event.target.closest('.nav-btn, .menu-item');
      jiggle(button);
      if (button) uiPop();
    });
  }

  const flight = setupFlight({
    camera, controls, canvas, idleMs,
    idleOrbitEnabled: () => !REDUCED_MOTION.matches,
  });
  // The hover rim is gone (see above): a soft glow instead (`hoverGlow.js`).
  const outlines = createHoverGlow();
  const screens = setupScreens(followChecklist);
  // A section read on its prop rather than beside it, of which there are two kinds: the
  // wall frames, a group of pictures each of which can be looked at on its own, and the
  // iPhone, whose app icons are links. Both answer `hover` and `reset` and both are
  // handed a click, so `index.js` holds them in one map and only the click parts differ.
  // Built off the section's own `propMode` rather than for `education` by name, so the
  // wiring stays about the flag and not about which prop happens to carry it.
  const onProp = {};
  for (const key of live) {
    const mode = SECTIONS[key]?.onProp && SECTIONS[key].propMode;
    if (mode === 'frames') {
      onProp[key] = setupWallFrames({ group: anchors[key].object, model, camera, outlines });
    } else if (mode === 'apps') {
      onProp[key] = setupPhoneApps({ group: anchors[key].object });
    } else if (mode === 'sheet') {
      onProp[key] = setupSheetPrompt({ group: anchors[key].object });
    } else if (mode === 'chess') {
      // The one section that can fail to build — the set is read for its pieces, and
      // a re-import that renames them would throw. The dock already has its button,
      // so the set is then simply looked at, the way the mural is.
      try {
        onProp[key] = setupChess({ group: anchors[key].object });
      } catch (error) {
        console.warn('[resume] the chess set cannot be played:', error);
        onProp[key] = { hover: () => false, open: () => true, reset() {} };
      }
    } else if (mode === 'magazine') {
      // Page turns are handled by the magazine's own canvas listener.
      continue;
    } else if (mode === 'mural') {
      // Something simply read where it hangs: nothing on it to hover or open, so a
      // click anywhere while it is up — the chalk itself included — steps back out,
      // the way a tap off any prop does.
      onProp[key] = { hover: () => false, open: () => (dismiss(), true), reset() {} };
    } else if (SECTIONS[key]?.onProp) {
      console.warn(`[resume] section "${key}" is read on its prop but names no propMode`);
    }
  }
  // Painted once and left there. A display in a workroom is not blank, and a section
  // that lives on its own screen should be readable from across the room — walking up
  // to it is what opening the section does, not what makes the text appear.
  for (const key of live) {
    if (SECTIONS[key]?.screen) screens.paint(anchors[key].object, SECTIONS[key]);
  }
  // …and painted again whenever the visitor sees something new: the iPad's boxes tick
  // and its share goes up (`seen.js`).
  if (anchors.blog) onSeen(() => screens.paint(anchors.blog.object, SECTIONS.blog));

  const guitarObject = model.getObjectByName('Guitar_on_stand');
  const cubeObject = model.getObjectByName('Rubiks_cube');
  let cubeGame;
  function playCube() {
    cubeGame ??= createCubeGame(cubeObject, camera, canvas, returnToRoom => {
      controls.enabled = true;
      if (!returnToRoom) return;
      moveDock(() => document.body.classList.remove('dock-only'));
      picking.setEnabled(true);
      flight.to(null);
    });
    closeMenu();
    picking.setEnabled(false);
    controls.enabled = false;
    flight.setDrift(0, 0);
    moveDock(() => document.body.classList.add('dock-only'));
    flight.to(cubeGame.enter());
  }

  // Keep the magazine's normal click-to-turn behaviour from the room.
  const { magazine, ...pickable } = anchors;
  const picking = setupPicking({
    cubeObject,
    onCube() {
      if (flight.flying || openKey || guitar?.active || cubeGame?.active) return;
      playCube();
    },
    guitarObject,
    anchors: pickable,
    camera,
    canvas,
    // Cast whole, so what is in front of a prop takes the click rather than the prop.
    model,
    outlines,
    // Clickable on their own, so a click on one is not a click on nothing.
    swallow: [magazine?.object,
      model.getObjectByName('Magic_Mouse'), model.getObjectByName('Blender_mug'),
      model.getObjectByName('Apple_Pencil'),
      model.getObjectByName('AirPods_Max'), model.getObjectByName('HomePod_mini'),
      model.getObjectByName('HomePod_mini_2')].filter(Boolean),
    // …and the rest of the room's props (`propClick.js`).
    props,
    onOpen: (key) => open(key),
    // With nothing open, a click on empty room flies back to the overview — the way
    // home after orbiting or zooming away, or down from the wide shot. From the
    // overview itself it does nothing: going up to the wide shot is the view button's
    // job alone. Not mid-flight: a click during the opening trip would restart it.
    onMiss: () => {
      if (openKey || flight.flying || flight.atOverview) return;
      flight.to(null, 0);
    },
    // Click off the prop being read and the room comes back — the counterpart of the
    // back button, for anyone who never looks at the chrome.
    // …except while a single print is being read: that click steps back out to the whole
    // composition first, so the way out of a frame is the same click that got into it.
    onDismiss: () => dismiss(),
    // With no label on the prop, the HUD is what says which one is under the pointer.
    // A section drawn as a window — the Notes app on the main display — takes its own
    // clicks and hovers while it is being read. Both return whether the window used
    // the event, which is what tells `picking.js` to stop there. The phone's icons are
    // the same bargain, and the only one of the three that does not move the camera: an
    // icon opens its link and leaves the room where it is, and a click that misses every
    // icon is nobody's.
    onScreenClick: (key, hit) => {
      const prop = onProp[key];
      if (!prop) return screens.click(anchors[key].object, hit.uv);
      if (!prop.open) return focusFrame(key, hit);
      // The hit itself, not just the mesh: a tap on the phone's progress or volume bar
      // is a *position* along it, which only the intersection can say.
      return Boolean(prop.open(hit.object, hit));
    },
    onScreenHover: (key, hit) => {
      if (!key) return false;
      // A wall of pictures hovers per print, a phone per app icon; a screen hovers per
      // row of its window.
      if (onProp[key]) return onProp[key].hover(hit?.object ?? null);
      return screens.hover(anchors[key].object, hit?.uv ?? null);
    },
  });

  let openKey = null;
  let revealTimer = 0;

  /**
   * Applies `change` — a class that moves the dock — and slides each button from where
   * it was to where it lands, so the dock travels into its corner and back rather than
   * jumping. A FLIP: measured before and after, then played from the old spot.
   */
  function moveDock(change) {
    const buttons = [...dockEl.children];
    const before = buttons.map((button) => button.getBoundingClientRect());
    change();
    if (REDUCED_MOTION.matches) return;
    buttons.forEach((button, i) => {
      const after = button.getBoundingClientRect();
      // Hidden before or after (the view button in dock-only): nothing to travel.
      if (!before[i].width || !after.width) return;
      const dx = before[i].left - after.left;
      const dy = before[i].top - after.top;
      if (!dx && !dy) return;
      button.animate(
        [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }],
        { duration: 450, easing: 'cubic-bezier(.22, .8, .24, 1)' },
      );
    });
  }

  /**
   * Steps back out of whatever is being read: a single focused print to its whole
   * composition first, otherwise the section to the room. Shared by the tap off the
   * prop and the phone's back button.
   */
  function dismiss() {
    if (guitar?.active) leaveGuitar();
    else if (focused) focusFrame(openKey, null);
    else open(null);
  }
  /** The single print being read inside an `onProp` section, if the camera is down on one. */
  let focused = null;

  /**
   * Flies to one print of a `onProp` section, or back out to the whole composition.
   *
   * Called for every click that lands while such a section is open: a print that is not
   * the one already focused is flown to, and anything else — the frame around it, the
   * wall, a second click on the print itself — steps back out. Returns true either way,
   * which is what tells `picking.js` the click was used and the section should stay open.
   */
  function focusFrame(key, hit) {
    const next = hit && !focused ? onProp[key]?.anchorFor(hit.object) : null;
    focused = next;
    flight.to(next ?? anchors[key], 0);
    return true;
  }

  function open(key, fly = true) {
    if (cubeGame?.active) cubeGame.exit(false);
    const next = panels.show(key);
    // Before the screens are set below: a first sight repaints the pad (`onSeen`).
    if (next !== 'magazine') markSeen(next); // Count the first page turn.
    const leaving = openKey;
    // The window being left goes back to full-screen; the one being opened shrinks to
    // its phone layout on a narrow screen — the moment it is read, not before.
    if (openKey && SECTIONS[openKey]?.screen) screens.setCompact(anchors[openKey].object, false);
    if (next && SECTIONS[next]?.screen) screens.setCompact(anchors[next].object, SHEET.matches);
    openKey = next;
    // Told on every open and close, so whatever listens (the printer's sound, in
    // `main.js`) knows whether the camera is down on a prop or back in the room.
    onFocus?.(Boolean(next));
    clearTimeout(revealTimer);
    if (next === 'contact') watchFace?.wake();
    // A section is opened on the whole of its prop, never on the print left focused the
    // last time it was read.
    focused = null;
    for (const group of Object.values(onProp)) group.reset();
    // A section with something to start when the camera comes down — the chess game
    // wakes its engine and shows its card.
    if (next) onProp[next]?.enter?.();

    // Measured before the flight, not after: the lens shift that keeps the prop clear
    // of the sidebar has to be sized from a width the panel has not taken yet. On a
    // narrow screen the panel is a bottom sheet spanning the full width, so there is
    // no free half to shift the prop into — pass no width and the lens stays centred.
    const width = next && !SHEET.matches ? panels.widthOf(next) : 0;
    // Closing a section goes back to the overview — except one read from outside the
    // room, the mural on the back wall: that was reached from the wide shot, and the
    // way out is back up to it, not down to the desk on the far side of the concrete.
    const wasOutside = !next && openKey === null && leaving && SECTIONS[leaving]?.outside;
    if (wasOutside) flight.toWide();
    // From the guitar to the phone the straight line runs through the desk, so that
    // one trip bows in toward the middle of the room (see `INWARD` in `flight.js`).
    else if (fly) flight.to(next ? anchors[next] : null, width, {
      inward: guitar?.active && next === 'contact',
      // Even a 2% overshoot from the wide shot can carry the lens through the glass.
      overshoot: next !== 'contact',
    });

    // Down on any prop, Menu, Contact and Sound stay to hand and move into the corner
    // the name held; the name, the blurb and the view button go. A section with a
    // text panel also sets `reading`, which on a phone lifts the dock clear of the
    // bottom sheet.
    if (guitar?.active) leaveGuitar({ fly: false });
    moveDock(() => {
      document.body.classList.toggle('dock-only', Boolean(next));
      document.body.classList.toggle('reading', Boolean(next && hasPanel(SECTIONS[next])));
    });
    toggle(introEl, true);
    toggle(dockEl, true);
    // Only ever displayed on a phone — the stylesheet keeps it off a desktop.
    backBtn.hidden = !next;
    closeMenu();
    picking.setEnabled(!next);
    picking.setReading(next);
    // Back to a level lens: the drift belongs to whatever is open now, not to the
    // pointer's last position over what was.
    flight.setDrift(0, 0);
    // A screen is opened where it was last left — the group picked in Shortcuts, the
    // note open in Notes, how far a page was read — the way the machines themselves
    // would keep it. Nothing is rewound; `screens.rewind()` stays for a reload.
    // Held rather than hovered: the pointer is off in the panel by now, and the prop
    // being read is the one thing on screen that should still be lit. A section shown
    // on its own screen is the exception — it is already the brightest thing in the
    // room, and a rim around it only fences off what you are trying to read.
    outlines.hold(next && hasPanel(SECTIONS[next]) ? anchors[next].object : null);

    // Halfway through the flight, so the panel arrives with the camera rather than
    // ahead of it. A section read off its own screen has nothing to reveal — its text
    // has been on the display all along.
    if (next && hasPanel(SECTIONS[next])) {
      revealTimer = setTimeout(() => panels.reveal(next), FLIGHT_MS * 0.5);
    }
  }

  function followChecklist(id) {
    if (id === 'theme') {
      toggleTheme();
      markSeen('theme');
    } else if (id === 'rubik' || id === 'guitar') {
      if (id === 'rubik' ? !cubeObject : !guitar) return;
      open(null, false);
      if (id === 'rubik') playCube();
      else playGuitar(true);
    } else {
      const key = id === 'music' ? 'contact' : id;
      if (anchors[key]) open(key);
    }
  }

  function playGuitar(inward = false) {
    markSeen('guitar');
    flight.to(guitarAnchor, 0, { inward });
    picking.setEnabled(false);
    controls.enabled = false;
    // Menu, Contact and Sound stay, as over the chess board; the name, the blurb and
    // the view button go.
    moveDock(() => document.body.classList.add('dock-only'));
    backBtn.hidden = false;
    closeMenu();
    flight.setDrift(0, 0);
    guitar.enter();
  }

  // The guitar: not a section — nothing to read — but a prop to fly down to and play.
  // A click on it from the room flies in and hands the pointer to `guitarPlay.js`; the
  // orbit is locked the whole time, so a drag strums rather than turns the room. Only
  // from the room at rest, like `onMiss`: not over a section, and not mid-flight.
  const guitarAnchor = guitarObject && guitarSound
    ? guitarView(guitarObject, camera)
    : null;
  const guitar = guitarAnchor
    ? setupGuitarPlay({
      camera, canvas, guitar: guitarObject, sound: guitarSound,
      onRequest: () => {
        if (openKey || flight.flying || guitar.active) return;
        playGuitar();
      },
      onExit: () => leaveGuitar(),
    })
    : null;

  /**
   * Puts the room back after the guitar. `fly: false` is for `open()`, which is leaving
   * for a section from the dock and sets the camera, chrome and picking itself.
   */
  function leaveGuitar({ fly = true } = {}) {
    if (!guitar?.active) return;
    guitar.exit();
    controls.enabled = true;
    if (!fly) return;
    flight.to(null, 0);
    picking.setEnabled(true);
    moveDock(() => document.body.classList.remove('dock-only'));
    backBtn.hidden = true;
  }

  /** Run once a frame from the render loop, before `renderer.render`. */
  const update = (dt = 0) => {
    flight.update();
    cubeGame?.update(dt);
    picking.update();
    // A section with pieces of its own in motion — the chess game's — moves them here.
    for (const group of Object.values(onProp)) group.update?.(dt);
    // The glyph follows the view whichever way it got there — the button, a click on
    // empty room, or closing the mural.
    dock.setWide(flight.wideView);
  };

  // The view drifts with the pointer — browsing the room or reading a section — so the
  // scene is never a still image. Fed as a fraction of the viewport; `flight.js` turns
  // it into a lens shift rather than moving the camera.
  canvas.addEventListener('pointermove', (event) => {
    // A mouse only: a finger on the screen is scrolling or orbiting, not leaning. And
    // only while hovering: a held button is a drag, which belongs to the orbit — with
    // a prop open its tilt band is narrow enough that a lean chasing the pointer would
    // outweigh it — so the lean holds where it was until the mouse is released.
    if (event.pointerType === 'touch' || event.buttons) return;
    const rect = canvas.getBoundingClientRect();
    flight.setDrift(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      ((event.clientY - rect.top) / rect.height) * 2 - 1
    );
  });
  canvas.addEventListener('pointerleave', () => flight.setDrift(0, 0));

  // The wheel reads the page only where the page is: pointer on the screen being
  // read, and it scrolls; anywhere else it belongs to the camera, so a section can
  // be backed away from without closing it. Captured so it runs before
  // `OrbitControls`, which is on the same canvas and would otherwise dolly on the
  // same turn.
  canvas.addEventListener(
    'wheel',
    (event) => {
      if (!openKey || !SECTIONS[openKey]?.screen) return;
      // Null off the prop being read — `picking.update()` recasts once a frame and
      // only reports a UV for that one screen.
      if (!picking.screenUv) return;
      // The pointer picks the column: the list on the left, the note on the right.
      const moved = screens.scroll(
        anchors[openKey].object, event.deltaY * SCROLL_RATE, picking.screenUv
      );
      if (!moved) return;
      event.preventDefault();
      event.stopPropagation();
    },
    { capture: true, passive: false }
  );

  const onResize = () => {
    flight.applyOffset();
  };
  window.addEventListener('resize', onResize);

  // The anchors were fitted at load, to that viewport's shape; crossing the breakpoint
  // is when the shape — and, for the Notes window, what is framed — actually changes.
  SHEET.addEventListener('change', () => reframeAnchors(anchors, model, camera));

  // A finger reads the page: dragging on the open screen scrolls it, where a mouse has
  // the wheel. Once the drag is a scroll the orbit is switched off for the rest of the
  // gesture — `OrbitControls` reads `enabled` per move — so the room does not turn
  // under the page. A drag that starts off the screen is the camera's, as ever.
  let touch = null;
  canvas.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'touch' || !openKey || !SECTIONS[openKey]?.screen) return;
    touch = { y: event.clientY, scrolling: false };
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!touch || event.pointerType !== 'touch') return;
    // Whether the finger is on the screen is only known a frame after it lands —
    // `picking.update()` casts once a frame — so it is asked here, not on the press.
    if (!touch.scrolling && !picking.screenUv) return;
    const dy = touch.y - event.clientY;
    if (!touch.scrolling && Math.abs(dy) < TOUCH_SLOP) return;
    touch.y = event.clientY;
    const moved = screens.scroll(anchors[openKey].object, dy * TOUCH_RATE, picking.screenUv);
    if (moved && !touch.scrolling) {
      touch.scrolling = true;
      controls.enabled = false;
    }
  });
  const endTouch = () => {
    if (touch?.scrolling) controls.enabled = true;
    touch = null;
  };
  canvas.addEventListener('pointerup', endTouch);
  canvas.addEventListener('pointercancel', endTouch);

  document.title = `${PROFILE.name} — ${PROFILE.role}`;

  /**
   * The opening flight, from the wide view the room loaded at down to the desk — which
   * is the view "back" returns to from then on.
   */
  let blurbDrop = null;
  function intro({ position, target }) {
    dock.enter();
    blurbDrop = enterBlurb(introText, dock.menuBtn);
    flight.fly(position, target, 'View — desk');
  }

  /** The desk view worked out again for a screen turned to another shape — see `flight.reframe`. */
  const reframe = ({ position, target }) => {
    flight.reframe(position, target);
    if (cubeGame?.active) flight.to(cubeGame.anchor());
  };

  /**
   * The blurb while the room is orbited (`body.orbiting`, set by `main.js`): `dismiss`
   * drops a droplet still playing so the pane just slides away under its stylesheet,
   * `reopen` plays the entrance again from the Menu button once the camera has
   * rested. On a desktop the blurb is plain text and both are no-ops.
   */
  const blurb = {
    dismiss() { blurbDrop?.cancel(); blurbDrop = null; },
    reopen() {
      if (!introText) return;
      blurbDrop?.cancel();
      blurbDrop = enterBlurb(introText, dock.menuBtn, { delay: 0, duration: 1000 });
    },
  };

  /** Whether the camera is flying or the lean is still settling — `main.js` keeps the
   *  full frame rate up while it is. */
  const isFlying = () => flight.moving;
  /** Whether anything the resume owns is moving: the camera, or a section's own pieces. */
  const isBusy = () => flight.moving || cubeGame?.moving || Object.values(onProp).some((group) => group.busy?.());
  /** Whether a section's own pieces are moving, so `main.js` keeps their shadows with them. */
  const piecesMoving = () => cubeGame?.moving || Object.values(onProp).some((group) => group.moving?.());

  const lockZoomOut = (minPolar) => flight.lockZoomOut(minPolar);
  const pokeIdle = () => flight.pokeIdle();
  return {
    update, open, intro, reframe, isFlying, isBusy, piecesMoving, lockZoomOut, pokeIdle, blurb,
    get openKey() { return openKey; },
    get playingGuitar() { return guitar?.active ?? false; },
  };
}

/** Fades a bit of chrome out without collapsing the layout the labels dodge around. */
function toggle(element, visible) {
  if (!element) return;
  element.style.opacity = visible ? '1' : '0';
  element.style.pointerEvents = visible ? 'auto' : 'none';
  // Belt and braces: on the phone the drawn buttons went on taking taps under a
  // parent's `pointer-events: none` — each is composited on its own for its backdrop
  // blur — so the switch is put on every button too, and the whole thing is made
  // `inert`, which is the browser's own "nothing in here can be interacted with".
  element.inert = !visible;
  for (const button of element.querySelectorAll('button')) {
    button.style.pointerEvents = visible ? '' : 'none';
  }
}

/** The always-available list of sections, for anyone who would rather not hunt props. */
/**
 * The dock's and the menu's glyphs, inlined so they take the button's ink and cost no
 * request. The controls (list, link, back, camera, play, volume, sun, moon) are drawn
 * here as marker strokes in the sketch theme's hand — slightly wobbly lines that
 * overshoot a corner or stop just short of closing, as a pen leaves them — in place of
 * the SVG Repo glyphs kept in `tmp/originals/icons/`. The seven section glyphs, also kept
 * there, are drawn here as well, each a small picture of the prop its section flies
 * to — the iPhone for Contact, the portrait display for About — so the sheet reads as
 * a map of the desk.
 */
const ICONS = {
  back: '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="M19.5 12.2c-4.6-.4-9.6.1-14.6-.2M10.6 5.8c-2 2.1-3.9 4-5.9 6.2 2 2.1 4 4.1 6.1 6.3"/></svg>',
  camera: '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="M3.4 7.6c3.9-.2 7.9-.1 11.8 0 .6 0 1 .4 1 1 .1 2.4.1 4.8 0 7.1 0 .6-.5 1-1.1 1-3.9.1-7.8.1-11.7 0-.6 0-1-.5-1-1.1-.1-2.3-.1-4.6 0-6.9 0-.6.4-1.1 1.2-1.2M16.3 10.6l4.6-2.7c.1 2.8.1 5.5 0 8.3l-4.6-2.6"/></svg>',
  play: '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="M8.2 5.4c3.6 2.1 7.1 4.3 10.6 6.6-3.5 2.3-7 4.6-10.6 6.7-.2-4.4-.2-8.9.1-13.5"/></svg>',
  volumeUp: '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="M3.6 9.3c1.3.1 2.6 0 3.9 0l4.6-3.9c.2 4.4.1 8.8.1 13.2l-4.6-3.8c-1.3 0-2.6.1-4-.1-.1-1.8-.1-3.6 0-5.4zM15.4 9.2c1.3 1.7 1.3 4 .1 5.7M18 6.6c2.6 3 2.6 7.8-.1 10.9"/></svg>',
  volumeOff: '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="M3.6 9.3c1.3.1 2.6 0 3.9 0l4.6-3.9c.2 4.4.1 8.8.1 13.2l-4.6-3.8c-1.3 0-2.6.1-4-.1-.1-1.8-.1-3.6 0-5.4zM15.6 9.6l4.7 4.9M20.2 9.5c-1.6 1.6-3.1 3.3-4.7 5"/></svg>',
  list: '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="M4.4 7.6l.5-.2M8.2 7.6c3.5-.3 7.4.2 11-.2M4.5 12.1l.4.1M8 12.1c3.8.2 7.6-.3 11.2.1M4.4 16.7l.5-.1M8.3 16.6c3.4-.2 6.9.3 10.4-.1"/></svg>',
  link: '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="M10.4 13.7c-1.3-1.4-1.2-3.2.1-4.6l2.5-2.6c1.5-1.5 3.6-1.6 5-.2 1.4 1.4 1.3 3.5-.2 5l-1.3 1.3M13.7 10.4c1.3 1.4 1.2 3.3-.2 4.7l-2.5 2.5c-1.5 1.5-3.6 1.6-5 .2-1.4-1.4-1.3-3.5.2-5l1.4-1.3"/></svg>',
  contact: '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><rect x="7" y="2.75" width="10" height="18.5" rx="2.5"/><path d="M10.5 5.25h3" stroke-width="1.8"/></svg>',
  experience: '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><rect x="2.75" y="4.25" width="18.5" height="11.5" rx="1.5"/><path d="M12 15.75v3.5M8 19.25h8"/></svg>',
  cv: '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><rect x="5.75" y="3.75" width="12.5" height="16.5" rx="1.25"/><path d="M9.5 3.75V2.5h5v1.25M9 10h6M9 13h6M9 16h4"/></svg>',
  stack: '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><rect x="4.75" y="4.75" width="14.5" height="10" rx="1.25"/><path d="M2.5 17.75h19l-1.25 1.5H3.75z"/></svg>',
  about: '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><rect x="6.25" y="2.25" width="11.5" height="15.5" rx="1.5"/><path d="M12 17.75v2M8.5 19.75h7"/></svg>',
  education: '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><rect x="3.25" y="4.25" width="11" height="9" rx="1"/><rect x="9.75" y="10.75" width="11" height="9" rx="1"/></svg>',
  writing: '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><rect x="2.75" y="5.25" width="18.5" height="13.5" rx="2"/><rect x="5" y="7.5" width="14" height="9" rx=".5" stroke-width="1"/></svg>',
  sun: '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="M12 8.1c2.3-.1 4 1.7 3.9 4 0 2.2-1.8 3.9-4 3.9-2.2 0-3.9-1.8-3.9-4 .1-2.3 1.7-3.8 4.3-3.8M12 2.8v2.1M12.1 19.2l-.1 2M2.9 12.1h2M19.1 11.9h2.1M5.6 5.5l1.4 1.5M17 17.1l1.5 1.4M5.4 18.6l1.5-1.5M17.1 6.9l1.4-1.4"/></svg>',
  moon: '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="M19.9 14.6c-1 .4-2.1.6-3.3.6-4.6-.1-8.1-3.7-8-8.3 0-1.2.3-2.3.8-3.3-3.4 1.2-5.8 4.5-5.7 8.2.1 4.7 4 8.3 8.6 8.2 3.4-.1 6.4-2.2 7.8-5.6"/></svg>',
};

/** The sheet's rows, in reading order: section key → its glyph in `ICONS`. */
const MENU_ORDER = [
  ['contact', 'contact'],
  ['experience', 'experience'],
  ['resume', 'cv'],
  ['skills', 'stack'],
  ['about', 'about'],
  ['education', 'education'],
  ['blog', 'writing'],
];

/**
 * The dock: a Menu button that opens the sheet of sections, Contact as an icon on its
 * own, a sound button that mutes the printer's motors (and nothing else — every other
 * sound in the room keeps playing), and a view
 * button that swaps between the desk and the wide shot: a camera while the room is at
 * the desk, play while it is up at the wide shot — with a theme button between the
 * last two that flips the room's paper light ↔ dark. `onSound(muted)` is told each press
 * of the sound button, whose choice is kept for the next visit (`sound.js`), and
 * `onView()` each press of the view button; the returned
 * `setWide(wide)` keeps the view button's glyph matching where the room actually is.
 * The sheet lists every live section in `MENU_ORDER`, each with its glyph; its rows
 * open through the same `[data-open]` delegation in `panels.js` the old pills used.
 */
function buildDock(dock, keys, anchors, onSound, onView) {
  const none = { setWide() {}, enter() {}, menuBtn: null };
  if (!dock) return none;
  const menu = document.getElementById('menu');

  const menuBtn = document.createElement('button');
  menuBtn.className = 'nav-btn surface';
  menuBtn.id = 'menu-btn';
  menuBtn.setAttribute('aria-expanded', 'false');
  menuBtn.innerHTML = `${ICONS.list}<span>Menu</span>`;
  dock.appendChild(menuBtn);

  if (keys.includes('contact')) {
    const contact = document.createElement('button');
    contact.className = 'nav-btn is-icon surface';
    contact.setAttribute('data-open', 'contact');
    contact.setAttribute('aria-label', 'Contact');
    contact.innerHTML = ICONS.link;
    dock.appendChild(contact);
  }

  const sound = document.createElement('button');
  sound.className = 'nav-btn is-icon surface';
  sound.id = 'sound-btn';
  const showSound = (muted) => {
    sound.innerHTML = muted ? ICONS.volumeOff : ICONS.volumeUp;
    sound.setAttribute('aria-label', muted ? 'Unmute printer' : 'Mute printer');
    sound.setAttribute('aria-pressed', String(muted));
  };
  // Starts from the choice kept on an earlier visit (`sound.js`), which the printer
  // has already applied to itself.
  let muted = soundMuted();
  showSound(muted);
  sound.addEventListener('click', () => {
    muted = !muted;
    showSound(muted);
    setSoundMuted(muted);
    onSound?.(muted);
  });
  dock.appendChild(sound);

  // The theme button: the room's paper, light or dark (`theme.js`). It shows where a
  // press would take the room — the moon on light paper, the sun on dark — and keeps
  // up with a device switch as well as its own presses.
  const theme = document.createElement('button');
  theme.className = 'nav-btn is-icon surface';
  theme.id = 'theme-btn';
  const showTheme = (current) => {
    const dark = current === 'dark';
    theme.innerHTML = dark ? ICONS.sun : ICONS.moon;
    theme.setAttribute('aria-label', dark ? 'Light mode' : 'Dark mode');
    theme.setAttribute('aria-pressed', String(dark));
  };
  showTheme(currentTheme());
  onThemeChange(showTheme);
  theme.addEventListener('click', () => {
    toggleTheme();
    markSeen('theme');
  });
  dock.appendChild(theme);

  // The view button. Starts as the camera: the dock first shows once the intro has
  // landed at the desk.
  const view = document.createElement('button');
  view.className = 'nav-btn is-icon surface';
  view.id = 'play-btn';
  view.addEventListener('click', () => onView?.());
  dock.appendChild(view);
  let wideGlyph = null;
  const setWide = (wide) => {
    if (wide === wideGlyph) return;
    wideGlyph = wide;
    view.innerHTML = wide ? ICONS.play : ICONS.camera;
    view.setAttribute('aria-label', wide ? 'Desk view' : 'Room view');
  };
  setWide(false);

  // Every button starts unseen: the dock is hidden under `body.begin` anyway, but the
  // click lifts that a beat before `enter()` runs, and nothing should show in between.
  for (const button of dock.children) button.style.opacity = '0';
  const enter = () => enterDock(menuBtn, [...dock.querySelectorAll('.is-icon')]);

  if (!menu) return { setWide, enter, menuBtn };
  for (const [key, icon] of MENU_ORDER) {
    if (!keys.includes(key)) continue;
    const item = document.createElement('button');
    item.className = 'menu-item';
    item.setAttribute('data-open', key);
    item.innerHTML = `${ICONS[icon]}<span>${anchors[key].label}</span>`;
    menu.appendChild(item);
  }
  setupMenu(menu, menuBtn);
  return { setWide, enter, menuBtn };
}

/**
 * The phone's intro blurb, born out of the Menu button: once the pill has landed, a
 * bubble rises from it, swells into a small disc and slides to the pane's bottom-left
 * corner, where it opens up and to the right into the pane, the text fading in once
 * there is room for it. Nothing on a desktop, where the blurb is not a pane.
 */
function enterBlurb(el, menuBtn, { delay = 800, duration = 1400 } = {}) {
  if (!el) return null;
  const circle = 44;
  const pane = DOMRect.fromRect(el.getBoundingClientRect());
  // Measured as laid out: on the way back from an orbit the pane is still slid down
  // by `body.orbiting`'s transform (see index.html), which the rect would include.
  const matrix = new DOMMatrix(getComputedStyle(el).transform);
  pane.x -= matrix.e;
  pane.y -= matrix.f;
  const from = { x: 0, y: 0 };
  if (menuBtn) {
    // Measured untransformed — the button's own droplet has it at scale(0) right now,
    // so its client rect is a point — and aimed at where that droplet's disc sits: the
    // pill's left end. The bubble's disc rests in the pane's bottom-left corner; this
    // puts its centre on the button's disc centre.
    const parent = menuBtn.offsetParent?.getBoundingClientRect() ?? { left: 0, top: 0 };
    const left = parent.left + menuBtn.offsetLeft;
    const top = parent.top + menuBtn.offsetTop;
    const size = menuBtn.offsetHeight;
    from.x = left + size / 2 - (pane.left + circle / 2);
    from.y = top + size / 2 - (pane.bottom - circle / 2);
  }
  const drop = dropIn(el, {
    width: pane.width,
    height: pane.height,
    circle,
    // About its own centre, so the disc grows in place on the button rather than
    // off one corner; the pane's left and bottom are pinned by the stylesheet, so the
    // opening still spreads up and to the right.
    origin: 'center',
    from,
    travel: true,
    delay,
    label: [...el.children],
    duration,
  });
  drop.then(() => { el.style.opacity = ''; });
  return drop;
}

/**
 * The dock's entrance, played once as the intro flight starts. Menu arrives as the
 * droplet (`dropIn`), then the round buttons pop out of it in turn, each from inside
 * the one before it (52px plus the 10px gap), with a glint of brightness as it clears.
 */
function enterDock(menuBtn, icons) {
  dropIn(menuBtn, {
    width: menuBtn.offsetWidth,
    height: menuBtn.offsetHeight,
    label: menuBtn.querySelector('span'),
  }).then(() => { menuBtn.style.opacity = ''; });

  icons.forEach((icon, i) => {
    if (typeof icon.animate !== 'function' || REDUCED_MOTION.matches) {
      icon.style.opacity = '';
      return;
    }
    const pop = icon.animate([
      { offset: 0, transform: 'translateX(-62px) scale(.25)', opacity: 0, filter: 'brightness(1)' },
      { offset: 0.5, transform: 'translateX(-17px) scale(.9)', opacity: 1, filter: 'brightness(1.6)' },
      { offset: 1, transform: 'translateX(0) scale(1)', opacity: 1, filter: 'brightness(1)' },
    ], { duration: 650, delay: 900 + 260 * i, easing: SPRING_OVER, fill: 'both' });
    pop.onfinish = () => {
      pop.cancel();
      icon.style.opacity = '';
    };
  });
}

/**
 * Opens and closes the sheet: the button toggles it, a click anywhere else or Escape
 * closes it, and so does opening a section (`open()` calls `closeMenu`).
 */
let closeMenu = () => {};
function setupMenu(menu, button) {
  // The sheet opens as a droplet from the corner nearest the button — below it on a
  // desktop, above it on a phone — the rows fading in as it fills out. The stylesheet's
  // own transition still takes it away; a sheet closed mid-arrival drops the droplet.
  let opening = null;
  const set = (on) => {
    const was = menu.classList.contains('is-open');
    menu.classList.toggle('is-open', on);
    button.setAttribute('aria-expanded', String(on));
    if (on && !was) {
      opening?.cancel();
      opening = dropIn(menu, {
        width: menu.offsetWidth,
        height: menu.offsetHeight,
        circle: 44,
        // Up from the dock at the foot of a phone; down from it anywhere else,
        // including a phone reading a section, where the dock sits at the top.
        origin: SHEET.matches && !document.body.matches('.reading, .playing-cube') ? 'left bottom' : 'left top',
        label: [...menu.children],
        soft: true,
        duration: 520,
        reveal: { step: 30, ms: 140, lead: 200 },
      });
    } else if (!on && opening) {
      opening.cancel();
      opening = null;
    }
  };
  closeMenu = () => set(false);
  button.addEventListener('click', () => set(!menu.classList.contains('is-open')));
  document.addEventListener('click', (event) => {
    if (!event.target.closest?.('#menu, #menu-btn')) set(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') set(false);
  });
}
