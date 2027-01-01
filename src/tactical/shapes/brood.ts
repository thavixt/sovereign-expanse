// The Thorn Brood's ships: grown, not built. Curved carapaces, mandible prows, segments and
// spines, and no straight lines where a curve will do.
import { arc, ellipse, mirrored, pair, ring, type ShapeSet } from './kit'

export const BROOD: ShapeSet = {
  // A slim seed feeling ahead with two antennae.
  scout: {
    hull: mirrored([[1, 0], [0.7, 0.14], [0.2, 0.22], [-0.4, 0.24], [-0.8, 0.16], [-0.95, 0]]),
    mounts: [[0.1, 0, 0.1]],
    lines: [[[0.85, 0.06], [1.25, 0.3]], [[0.85, -0.06], [1.25, -0.3]]],
    engines: [[-0.95, 0, 0.13]],
  },
  // A swollen spore sac, spiked to burst.
  suicideBomber: {
    hull: mirrored(arc(0.1, 0, 0.75, 0.45, 0, Math.PI, 9)),
    parts: [[[0.85, 0.12], [1.15, 0], [0.85, -0.12]], ...pair([[0.35, 0.4], [0.18, 0.75], [-0.05, 0.42]])],
    mounts: [[0.15, 0, 0.25]],
    engines: [[-0.65, 0, 0.14]],
  },
  // A curved claw.
  frigate: {
    hull: mirrored([[1, 0], [0.6, 0.12], [0.1, 0.3], [-0.3, 0.55], [-0.85, 0.75], [-0.55, 0.35], [-0.6, 0.15], [-0.7, 0]]),
    lines: [[[0.5, 0], [-0.4, 0]]],
    engines: [[-0.62, 0.22, 0.1], [-0.62, -0.22, 0.1]],
  },
  // A long body carrying egg sacs of warriors on both flanks.
  troopTransport: {
    hull: mirrored(arc(0, 0, 0.95, 0.3, 0, Math.PI, 8)),
    parts: [ellipse(-0.1, 0.52, 0.42, 0.2, 12), ellipse(-0.1, -0.52, 0.42, 0.2, 12)],
    mounts: [[0.55, 0, 0.1]],
    lines: [[[-0.1, 0.32], [-0.1, 0.72]], [[-0.1, -0.32], [-0.1, -0.72]]],
    engines: [[-0.95, 0, 0.12]],
  },
  gravTransport: {
    hull: mirrored(arc(0, 0, 0.95, 0.34, 0, Math.PI, 8)),
    parts: [ellipse(-0.15, 0.56, 0.36, 0.18, 12), ellipse(-0.15, -0.56, 0.36, 0.18, 12), ellipse(0.1, 0, 0.3, 0.16, 12)],
    lines: [[[-0.5, 0.42], [-0.5, -0.42]]],
    engines: [[-0.95, 0.14, 0.1], [-0.95, -0.14, 0.1]],
  },
  // A segmented wasp with swept wings.
  destroyer: {
    hull: mirrored([[1.15, 0], [0.8, 0.1], [0.45, 0.16], [0.3, 0.1], [0.1, 0.18], [-0.2, 0.2], [-0.4, 0.12], [-0.6, 0.22], [-0.95, 0.18], [-1, 0]]),
    parts: pair([[0.1, 0.18], [-0.05, 0.7], [-0.35, 0.75], [-0.25, 0.22]]),
    mounts: [[0.6, 0, 0.08], [0, 0, 0.09]],
    engines: [[-0.98, 0.1, 0.1], [-0.98, -0.1, 0.1]],
  },
  // A seed pod around a single great egg.
  colonyShip: {
    hull: mirrored(arc(0, 0, 0.95, 0.7, 0, Math.PI, 10)),
    mounts: [[0.1, 0, 0.45]],
    lines: [[[-0.55, 0.5], [-0.55, -0.5]]],
    engines: [[-0.95, 0.25, 0.12], [-0.95, -0.25, 0.12]],
  },
  // A horned beetle: the horn is the gun.
  monitor: {
    hull: mirrored([[1.25, 0], [0.95, 0.08], [0.6, 0.12], [0.5, 0.4], [0.2, 0.68], [-0.3, 0.75], [-0.75, 0.6], [-0.95, 0.3], [-0.95, 0]]),
    mounts: [[0.15, 0, 0.28]],
    lines: [[[-0.15, 0], [-0.95, 0]], [[0.35, 0.55], [-0.7, 0.45]], [[0.35, -0.55], [-0.7, -0.45]]],
    engines: [[-0.95, 0.2, 0.13], [-0.95, -0.2, 0.13]],
  },
  // A mantis with its forelimbs raised.
  cruiser: {
    hull: mirrored([[1, 0], [0.7, 0.18], [0.3, 0.32], [-0.2, 0.45], [-0.7, 0.42], [-0.95, 0.22], [-0.9, 0]]),
    parts: pair([[0.55, 0.22], [1.05, 0.45], [0.92, 0.56], [0.35, 0.38]]),
    mounts: [[0.3, 0, 0.13], [-0.25, 0, 0.15]],
    lines: [[[0.0, 0.42], [-0.6, 0.15]], [[0.0, -0.42], [-0.6, -0.15]]],
    engines: [[-0.9, 0.25, 0.12], [-0.9, -0.25, 0.12], [-0.92, 0, 0.1]],
  },
  // A stinger through a hooked ring of bone.
  planetCracker: {
    hull: mirrored([[1.25, 0], [1.0, 0.1], [-0.95, 0.12], [-0.95, 0]]),
    parts: [ring(-0.15, 0.5, 0.72, 0.9)],
    mounts: [[1.0, 0, 0.14], [-0.15, 0, 0.22]],
    engines: [[-0.95, 0, 0.14]],
  },
  // The hive queen: a vast segmented body with mandibles and rows of spines.
  battleship: {
    hull: mirrored([[1.2, 0], [0.95, 0.15], [0.7, 0.22], [0.55, 0.3], [0.3, 0.42], [0, 0.48], [-0.3, 0.56], [-0.6, 0.6], [-0.85, 0.5], [-1, 0.3], [-1.05, 0]]),
    parts: [
      ...pair([[0.7, 0.22], [1.25, 0.5], [1.05, 0.62], [0.5, 0.4]]),
      ...pair([[0.12, 0.46], [0, 0.85], [-0.15, 0.5]]),
      ...pair([[-0.35, 0.56], [-0.52, 0.92], [-0.62, 0.6]]),
    ],
    mounts: [[0.55, 0, 0.1], [0.15, 0, 0.13], [-0.3, 0, 0.15], [-0.68, 0, 0.12]],
    lines: [[[0.4, 0.36], [0.4, -0.36]], [[-0.1, 0.5], [-0.1, -0.5]], [[-0.5, 0.58], [-0.5, -0.58]]],
    engines: [[-1.02, 0.18, 0.1], [-1.02, -0.18, 0.1]],
  },
  // A space base: a swollen hive-pod bristling with spines, three gun sacs.
  spaceBase: {
    hull: ellipse(0, 0, 0.72, 0.64, 18),
    parts: [...pair([[0.45, 0.45], [0.85, 0.85], [0.3, 0.6]]), ...pair([[-0.35, 0.55], [-0.6, 0.95], [-0.6, 0.45]]), [[0.65, 0.15], [1.05, 0], [0.65, -0.15]]],
    mounts: [[0.15, 0, 0.22], [-0.3, 0.28, 0.13], [-0.3, -0.28, 0.13]],
    lines: [arc(0, 0, 0.45, 0.42, 0.6, Math.PI * 2 - 0.6)],
    engines: [[-0.7, 0, 0.07]],
  },
}
