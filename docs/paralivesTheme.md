# Paralives theme: roadmap

The whole site (the room, every object, light and dark mode, buttons, panels, dialogs,
the loading screen) is being restyled in the look of the game Paralives: soft, warm,
cozy and stylised. It **replaces** the sketch theme (flat paint plus black marker ink,
`src/sketch.js` + `src/sketchOutline.js`).

The look itself is written down in **`docs/paralivesStyle.md`** (the style notes from
1a). Read it before any visual step.

**Every session working on this reads this file first**, then picks up at
"Start here". At the end of a step, tick it, add a line to the log and move the
pointer.

## Start here

- **Branch:** `paralivesTheme`, cut from `newThem` at `327f3d5` ("Update:: sketch theme").
  That commit is the last full sketch-theme state, so it is the point to go back to.
- **Done:** Phase 0, 1a.
- **Next:** **1b**, the palette as tokens. The open style questions are answered (see Decisions).

## Decisions

| Date       | Decision |
|------------|----------|
| 2026-10-27 | Paralives replaces the sketch theme; it is not added as a third switchable look. |
| 2026-10-27 | The sketch work was committed on `newThem` first, and Paralives runs on its own branch. |
| 2026-10-27 | The style is *inspired by* Paralives. No game assets, logos, fonts or screenshots go into the repo. |
| 2026-10-27 | No outlines; warm cream walls; honey wood floor; sage UI accent; Apple devices keep their real finishes, only warmed; Nunito font. |

## Style goals

- **Colour:** a warm pastel palette with soft creams, sage, dusty blue, terracotta
  and honey wood. Saturated, but never neon.
- **Light:** a soft gradient sky fill with a warm key light. Shadows are soft and
  low-contrast, never black.
- **Materials:** rounded and toy-like, with gentle shading, a soft rim light and
  slight colour variation. **No black ink outlines.**
- **Dark mode:** a cozy evening, not a black night. The room is warmly lit by the
  ScreenBar and the wall lamp, with the screens glowing.
- **UI:** a rounded, friendly font, pill-shaped buttons with soft drop shadows,
  bouncy easing on hover and press, and cards with large corner radii.
- **Unchanged:** the room's layout, every object's identity (logos, ports, the Mac
  Pro lattice, battlements…) and every interaction.

## How each object is done

These rules carry over from the sketch rollout:

1. Add the object to the lab (`src/lab/objects.js`, `npm run lab`) and tune it
   there, not in the full room.
2. Keep the details that make it recognisable, and drop only small noisy parts.
3. Never break something Arash has already approved. When he says "revert",
   revert exactly.
4. Re-cut its GLB (see CLAUDE.md, "Keep the models small"), dropping hidden parts.
   Report the size in KB before → after.
5. Material names are load-bearing (CLAUDE.md). Keep them.

## Phases

Each step is sized for one session. Every phase gets its own plan-mode pass before
anything is built.

### 0 Groundwork
- [x] 0a Commit the sketch work on `newThem` and create `paralivesTheme`.
- [x] 0b Write this roadmap and point CLAUDE.md at it.

### 1 Art direction
- [x] 1a Reference board and mood notes: what makes the look (light, palette, shapes, UI). Notes only, no copied images. → `docs/paralivesStyle.md`
- [ ] 1b Palette as tokens, light and evening, in one module shared by the JS (scene) and the CSS (UI).
- [ ] 1c Material vocabulary: wood, fabric, metal, plastic, glass, screen. Each one is a recipe built from the palette.
- [ ] 1d Lab "style compare" view: one object side by side under the old and the new look.

### 2 Render foundation
- [ ] 2a Soft stylised material module that takes over `sketch.js`'s role (`sketchObject` → `styleObject`).
- [ ] 2b Lighting rig in `environment.js`: warm key, sky/ground fill, soft shadows.
- [ ] 2c Tone mapping, colour grade, optional light bloom. Check the cost per tier in `quality.js`.
- [ ] 2d Switch the ink pass (`sketchOutline.js`) off behind a flag. Don't delete it yet.

### 3 Room shell
- [ ] 3a Walls and skirting.
- [ ] 3b Floor and carpet.
- [ ] 3c Window, blind and the sky outside.
- [ ] 3d Wall frames, wall lamp and outlet.

### 4 Furniture
- [ ] 4a Desk, its accessories and the mats.
- [ ] 4b Office chair.
- [ ] 4c Shelves, book sets and storage.

### 5 Large devices
- [ ] 5a Pro Display XDR.
- [ ] 5b Mac Pro.
- [ ] 5c MacBook Pro.
- [ ] 5d 3D printer and filament spools.
- [ ] 5e Pen display and paper tablet.

### 6 Small props
- [ ] 6a The Apple items on the desk: iPhone, iPad, Pencil, Watch, AirPods Max, trackpad, mouse.
- [ ] 6b Books and magazine.
- [ ] 6c Figurines, Rubik's cube, chess set.
- [ ] 6d Guitar, dumbbells, mug.
- [ ] 6e Cables and power strips.
- [ ] 6f Leftovers: HomePod minis, sticky notes, the chess move-highlight tiles.

### 7 In-world screens
- [ ] 7a Mac apps: Notes, TextEdit, Stack, the portfolio page.
- [ ] 7b Phone screen and music player.
- [ ] 7c Watch face.
- [ ] 7d Wallpaper and the in-screen icon style.

### 8 Dark mode
- [ ] 8a Evening scene lit warmly by the ScreenBar and wall lamp (replaces the night pass in `sketchOutline.js` / `lampLight.js`).
- [ ] 8b The screens' glow at night.
- [ ] 8c The light ↔ dark transition.

### 9 HTML UI
- [ ] 9a CSS tokens in `index.html` from the 1b palette.
- [ ] 9b Font swap: a self-hosted, rounded, freely licensed woff2 replaces Caveat (`public/fonts/`, `src/fonts.js`).
- [ ] 9c Buttons, pills, icon buttons, selects (`.btn`, `.nav-btn`, `.sketch`).
- [ ] 9d Dock and menu.
- [ ] 9e Panels and CV sheets (`src/resume/panels.js`).
- [ ] 9f Dialogs (`#ask`, `#chess-confirm`) and the chess bar.
- [ ] 9g Intro and the welcome card.
- [ ] 9h Redrawn icon set in `public/icons/`.

### 10 Loading and error
- [ ] 10a Overlay, progress bar and loading cube.
- [ ] 10b `error.html`.

### 11 Motion and feedback
- [ ] 11a Hover highlight on clickable objects: a soft glow rather than an outline.
- [ ] 11b Eased camera flights (`src/resume/flight.js`).
- [ ] 11c UI micro-animations and pops.
- [ ] 11d Click and UI sound check.

### 12 Optional: colour wheel
- [ ] 12a Let visitors recolour a few objects (a nod to Paralives' signature feature), with the choice remembered.

### 13 Cleanup and performance
- [ ] 13a Delete the sketch-only code: `sketchOutline.js`, the ink and print helpers in `sketch.js`, and the sketch parts of `roomSketch.js`.
- [ ] 13b Re-shrink every GLB and check the total download.
- [ ] 13c Low-tier device and mobile pass.
- [ ] 13d Update README and CLAUDE.md to describe the new theme. Remove the "in progress" pointer.

### 14 Release
- [ ] 14a Bump the version and the release date on the wall, merge to `main`, deploy.

## Log

One line per finished step: date, step, what changed, KB before → after.

- 2026-10-27 · 0a/0b · Sketch work committed as `327f3d5` on `newThem`, branch `paralivesTheme` created, roadmap written.
- 2026-10-27 · 1a · Style notes written (`docs/paralivesStyle.md`): sources, light, colour, materials, UI, dark mode, room translation table, six open questions.
