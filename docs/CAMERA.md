# The galaxy map at an angle (plan)

Today the galaxy map is a flat plane seen from straight above: `Camera` (`src/render/camera.ts`) is a centre point and
a zoom, and every layer (Pixi, the effects canvas, the sensor glow) maps the map to the screen with that one flat
transform (`worldToScreen` / `screenToWorld`).

The aim: show the galaxy as if viewing a hologram at an angle from a distance, so it feels like a space with depth
rather than a sheet of paper, while staying as readable and as easy to command as it is now.

**Ground rules:**

- **The player's view:** 35° by default; held ↑ / ↓ tilt it (0–50°), ← / → turn it (a Ctrl-drag or, on touch, two fingers
  do both), Home sets it back, and the angle
  and rotation are kept with the options (`settings.cameraTilt` / `cameraRotation`).
- **Readable first:** names, fleet icons and selection stay upright and legible; nothing important is hidden behind
  something nearer.
- **Same feel for orders:** clicks, taps, long presses, hovering, drag-to-pan, zoom towards the pointer, WASD and box
  selection all keep working, on desktop and touch.
- **Cosmetic:** nothing in `src/game/` changes. The map is still a plane of map coordinates; only how it is drawn does.
- **Same look on every device**, as everywhere else.

## Stage 0: the view with CSS (built, in play)

Tried first as a dev prototype, then made the player's view. In `src/render/view.ts`: `GalaxyCanvas` puts the map's
canvases (and the fleet selection box) on a plane element that CSS tilts (`perspective`, `rotateX`) and turns
(`rotateZ`) about its middle, sized for the angle and rotation so it fills the screen (`planeSize`, in steps of 64 px
so turning resizes the canvas now and then, not every frame). The map input reads pointers from `offsetX` / `offsetY`,
so clicks, taps, drags and zoom land on the plane as before. The renderer turns names and docked fleets back by the
rotation (`viewRotation`), so they stay upright and below / above their star, and WASD pans along the screen. Held
arrow keys change the view every frame (`VIEW_SPEED`); it is kept when they are let go.

Known limits (for stage 1): names and icons lean with the tilt, the minimap's view rectangle shows the whole plane,
and the plane costs more pixels to draw than the screen (about 2–3× at 35°).

The original plan for it: behind a dev-only switch, tilt the map's canvases with CSS: `perspective` and `rotateX` (about 35°) on the Pixi canvas
and the effects layer, the canvas drawn larger than the screen so the far edge isn't a visible trapezoid, and pointer
positions mapped back through the inverse of that 3D transform (`DOMMatrix`) so clicks still land.

What it shows: whether the angle feels right, and which angle. What it gets wrong (and why it isn't kept): everything
tilts with the map, so names and fleet icons are squashed and a little blurred.

## The approach, revised after stage 0

The first plan had the renderer project the whole map itself (every star, lane and ring placed through a projection).
Stage 0 showed a cheaper way that keeps everything working: the **surface stays on the CSS plane**, where lanes, the
sensor glow, orbits and rings get their perspective (and ellipses) for free and picking already works (`offsetX` /
`offsetY`), and only what must **stand upright** moves to a flat layer above the plane, placed by a projection that
repeats the CSS transform's maths. So the stages below replace the old ones.

## Stage 1: the projection, and names upright (built)

- **`projectToScreen`** (`view.ts`): a point of the plane (the map canvas's own coordinates) to where the CSS shows it
  on the screen, with its depth scale: turned (rotateZ) and tilted (rotateX) about the plane's middle, then perspective
  from the host's middle. Tested: flat it is the identity, the middle stays the middle, far is smaller, a quarter turn
  moves right to below.
- **The billboard layer** (`billboards.ts`, `BillboardLayer`): a flat Canvas 2D over the plane (made by `GalaxyCanvas`,
  pointer events pass through). Each system's name is drawn at its star's projected point, below the orbit as the tilt
  shows it, facing the viewer, 0.8–1.2× its size with depth, with a dark outline (cheap to redraw while panning).
  Redrawn only when the camera, the view, the names (`GalaxyRenderer.namesVersion`, `names()`) or the screen change.
  The renderer no longer draws names itself. A name can be clicked, right-clicked or long-pressed like its star
  (`BillboardLayer.nameAt`, from the boxes the names were drawn in).

## Stage 2: fleets upright (built)

Fleet icons are drawn on the billboard layer's second canvas (fleets move every frame while time runs, names only with
the camera): the renderer hands over `fleetBillboards` (each icon's picture, point and heading on the map canvas, its
size and opacity; `fleetsVersion`) where it used to place Pixi sprites, and each is drawn at its projected point,
facing the viewer, pointing where it heads as the screen shows it (the projection of a point a little ahead), 0.8–1.2×
with depth, farther ones first. Picking is measured on screen (`GalaxyRenderer.toScreen`, the view's projection): a
star or fleet is hit within its reach scaled as it is drawn there (`depthOf`, 0.8–1.2×), so near and far things are as
easy to hit as they look. Selection rings, movement lines and routes stay on the plane.

## Stage 3: depth and the hologram look (built)

- **Depth:** a shade over the plane (under names and fleets, so they stay crisp) darkens the screen's top, the far side,
  down to its middle, stronger the steeper the tilt (`depthShade` in `GalaxyCanvas`). The starfield stays on the plane.
- **The hologram grid:** faint lines every 120 map units over the galaxy and a margin round it (`drawGrid` in the
  renderer, under the lanes, redrawn with them); tilted, they converge towards the far side, the strongest cue that the
  galaxy is a hologram seen at an angle.
- **The minimap** shows exactly what the camera sees: the screen's corners found on the plane (`unprojectFromScreen`, the
  reverse of the projection, tested to round-trip) and then on the galaxy (`viewOutline`), a turned trapezoid lit like a
  beam from the camera's side (faint white, brightest at its near edge, fading towards the far one). A first version cast
  it from the point under the viewer's eye, far behind the screen's near edge: it lit ground that isn't on screen and grew
  with the tilt, so it was dropped. A test checks that a galaxy point is inside the outline exactly when it is on screen.
- **Effects** (`effectLayer.ts`) stay on the plane: blasts and lasers read well lying on it.
- **A soft edge:** the grid is full strength over the galaxy and fades out beyond it, to nothing 600 map units past its
  edge (on an ellipse round its bounds, in 6 steps of opacity, `GRID_FADE_STEPS`). A glow along charted space was left
  out: the sensor glow and the dimmed uncharted starfield already show it.
- **Cost:** the plane is sized exactly to what the screen shows (`planeSize`: the screen's corners found on the plane):
  about 1.5 screens of pixels at 35° (it was over 3, and over 7 turned 45°). Still to measure on a tablet with
  the FPS counter (a dev build's Options → Show FPS); if too slow there, Sharp graphics off draws it at a quarter of the pixels.

## Checking

- **Tests:** `projectToScreen` against the CSS transform's geometry, the view's limits and saved values
  (`src/__tests__/view.test.ts`).
- **By eye:** `npm run shots` (the map at desktop, tablet and phone sizes), and the playtester on touch: tapping small
  far stars, long-press orders, pinch zoom, at several tilts and rotations.
- **Speed:** the FPS counter (a dev build's Options → Show FPS) on a large galaxy with many fleets in flight, against a flat view.

## Open questions

- Decided: a gentle perspective (`PERSPECTIVE` 2400 px: at 35° the top of the screen is about 0.9× the middle), and names
  shrinking with depth as they do (0.8–1.2×).

## Files

- `src/render/view.ts`: the view (tilt, rotation, limits), the plane's size and CSS, `projectToScreen`.
- `src/render/billboards.ts`: the flat layers of upright things (names, fleet icons).
- `src/components/GalaxyCanvas.tsx`: the plane, the view keys' effect each frame, the layers.
- `src/render/input.ts`: the view keys; pointers in the canvas's own coordinates.
- `src/render/galaxyRenderer.ts`: `viewRotation` (docked fleets upright, WASD along the screen), `names()`.
- `src/components/Minimap.tsx`: the tilt and rotation beside it.
