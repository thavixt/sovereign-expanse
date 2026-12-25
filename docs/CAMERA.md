# The galaxy map at an angle (plan)

Today the galaxy map is a flat plane seen from straight above: `Camera` (`src/render/camera.ts`) is a centre point and
a zoom, and every layer (Pixi, the effects canvas, the sensor glow) maps the map to the screen with that one flat
transform (`worldToScreen` / `screenToWorld`).

The aim: show the galaxy as if viewing a hologram at an angle from a distance, so it feels like a space with depth
rather than a sheet of paper, while staying as readable and as easy to command as it is now.

**Ground rules:**

- **The player's view:** 35° by default; held ↑ / ↓ tilt it (0–50°), ← / → turn it, Home sets it back, and the angle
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

## Stage 1: the projection

- **One way from the map to the screen.** `Camera` gets a fixed tilt and a perspective projection: `project(x, y)` (a
  map point to the screen, with a depth scale) and `unproject(sx, sy)` (a screen point back onto the map plane), in
  place of `worldToScreen` / `screenToWorld`. Every layer and every input goes through them.
- **Picking:** stars, fleets and lane tips are hit-tested in screen space against their projected positions (so a
  far, smaller star is as easy to tap as before, `TOUCH_HIT_SCALE` included).
- **Panning:** dragging keeps the map point under the pointer under the pointer (unproject before and after). WASD pans
  along the plane: up moves away from the viewer.
- **Zoom:** towards the pointer, as now; the tilt stays the same at every zoom.
- **Limits:** the camera can't be dragged so far that the galaxy leaves the screen (the far side of a tilted plane
  covers more map per pixel, so the limits are worked out on the projected bounds).

## Stage 2: stars, lanes, names and fleets

- **Billboards:** stars, planets, names and fleet icons stay facing the viewer, placed at their projected point and
  scaled by depth, a little smaller towards the far edge (clamped, so far names stay readable).
- **Lanes and routes** stay straight lines (a tilted plane keeps straight lines straight): drawn between projected
  points, their width scaled by depth. Stubs into uncharted space, free-flight dotted lines and movement lines alike.
- **Order:** nearer things are drawn over farther ones (sorted by depth), so a near fleet covers a far star, not the
  other way round.
- **Cost:** with one flat transform, the map's containers only moved; now each star, name and fleet is placed every
  time the camera moves. With at most 100 systems that's cheap; lanes already redraw when the zoom settles.

## Stage 3: circles become ellipses

Everything round that lies on the plane is drawn as a flattened ellipse at its depth: planets' orbits, the sensor glow
(`sensorFog.ts`: its discs become ellipses on its small canvas, which then needs no change of scale), selection and
hover rings, battle rings, patrol and guard rings, megaproject beacons and their progress rings. Planets circling their
stars follow the ellipse.

## Stage 4: effects, depth and the hologram look

- **The effects layer** (`effectLayer.ts`: blasts, cracked planets, lasers, lance beams) places each effect at its
  projected point and scales it by depth.
- **Depth:** space dims slightly with distance, and the starfield behind the plane stays flat (it is the background,
  not on the plane).
- **The hologram touches**, tried one by one and kept only if they help: a faint grid on the plane, a soft edge where
  the galaxy ends, a gentle glow along charted space.
- **The minimap stays flat**; the view drawn on it becomes the trapezoid the tilted camera sees.

## Checking

- **Tests:** `project` and `unproject` round-trip (a map point projected and back is the same point, at several zooms
  and screen sizes); picking finds the star under a projected point; panning keeps the point under the pointer.
- **By eye:** `npm run shots` (the map at desktop, tablet and phone sizes), and the playtester on touch: tapping small
  far stars, long-press orders, pinch zoom.
- **Speed:** the FPS counter (`VITE_SHOW_FPS`) on a large galaxy with many fleets in flight, against the flat map.

## Open questions

- The angle: about 35° is a guess; the prototype decides it.
- How strong the perspective is (how much smaller the far edge): a gentle one reads best on small screens.
- Whether names should stay one size everywhere (easier to read) or shrink with depth (more depth).
- Later: letting the player tilt or turn the view.

## Files

- `src/render/camera.ts`: the tilt, `project` / `unproject`, limits.
- `src/render/galaxyRenderer.ts`: placing and sorting by depth, ellipses, lanes.
- `src/render/input.ts`: picking, panning, long press, box selection through `unproject`.
- `src/render/sensorFog.ts`, `effectLayer.ts`, `superweaponFx.ts`, `combatFx.ts`, `minimap.ts`, `mapView.ts`.
- `scripts/screenshots.mjs`: no change expected; it reaches scenes through the store.
