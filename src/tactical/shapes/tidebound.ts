// The Tidebound's ships: shaped by water. Smooth teardrops, fins and flukes, and domes.
import { arc, ellipse, mirrored, pair, ring, type ShapeSet } from './kit'

export const TIDEBOUND: ShapeSet = {
  // A small teardrop with a long tail fin.
  scout: {
    hull: mirrored([[1, 0], [0.85, 0.14], [0.55, 0.2], [0.1, 0.18], [-0.5, 0.1], [-0.95, 0.04], [-0.95, 0]]),
    parts: pair([[-0.4, 0.08], [-0.7, 0.4], [-0.85, 0.36], [-0.7, 0.06]]),
    mounts: [[0.5, 0, 0.12]],
    engines: [[-0.95, 0, 0.1]],
  },
  // A puffer, all spines.
  suicideBomber: {
    hull: mirrored(arc(0.05, 0, 0.75, 0.5, 0, Math.PI, 10)),
    parts: [...pair([[0.4, 0.38], [0.5, 0.68], [0.22, 0.46]]), ...pair([[-0.2, 0.46], [-0.3, 0.76], [-0.42, 0.4]])],
    mounts: [[0.2, 0, 0.24]],
    engines: [[-0.7, 0, 0.13]],
  },
  // A manta, its wings curving back.
  frigate: {
    hull: mirrored([[1, 0], [0.8, 0.12], [0.4, 0.3], [0, 0.6], [-0.4, 0.78], [-0.55, 0.6], [-0.45, 0.2], [-0.8, 0.06], [-0.8, 0]]),
    mounts: [[0.45, 0, 0.1]],
    engines: [[-0.75, 0.1, 0.09], [-0.75, -0.1, 0.09]],
  },
  // A whale with bubbles of troops along its flanks.
  troopTransport: {
    hull: mirrored(arc(0, 0, 1, 0.3, 0, Math.PI, 10)),
    parts: [ellipse(-0.2, 0.5, 0.35, 0.18, 12), ellipse(-0.2, -0.5, 0.35, 0.18, 12)],
    mounts: [[0.55, 0, 0.1]],
    engines: [[-0.98, 0.1, 0.1], [-0.98, -0.1, 0.1]],
  },
  gravTransport: {
    hull: mirrored(arc(0, 0, 1, 0.34, 0, Math.PI, 10)),
    parts: [ellipse(-0.25, 0.54, 0.3, 0.16, 12), ellipse(-0.25, -0.54, 0.3, 0.16, 12), ellipse(0.15, 0, 0.32, 0.15, 12)],
    lines: [[[-0.6, 0.36], [-0.6, -0.36]]],
    engines: [[-0.98, 0.12, 0.1], [-0.98, -0.12, 0.1]],
  },
  // A shark with pectoral fins.
  destroyer: {
    hull: mirrored([[1.2, 0], [0.9, 0.12], [0.4, 0.2], [-0.2, 0.2], [-0.7, 0.12], [-1, 0.3], [-0.9, 0]]),
    parts: pair([[0.2, 0.2], [-0.15, 0.62], [-0.3, 0.58], [-0.2, 0.2]]),
    mounts: [[0.5, 0, 0.09], [0.15, 0, 0.09]],
    engines: [[-0.92, 0, 0.1]],
  },
  // A great jellyfish dome trailing tendrils.
  colonyShip: {
    hull: mirrored(arc(0.05, 0, 0.9, 0.68, 0, Math.PI, 12)),
    mounts: [[0.1, 0, 0.48]],
    lines: [[[-0.6, 0.3], [-1, 0.42]], [[-0.85, 0], [-1.1, 0]], [[-0.6, -0.3], [-1, -0.42]]],
    engines: [[-0.85, 0.25, 0.11], [-0.85, -0.25, 0.11]],
  },
  // A narwhal: a round body behind one long tusk.
  monitor: {
    hull: mirrored([[1.3, 0], [1.3, 0.05], [0.55, 0.08], [0.5, 0.35], [0.2, 0.65], [-0.3, 0.72], [-0.75, 0.55], [-0.95, 0.25], [-0.95, 0]]),
    mounts: [[0.05, 0, 0.3]],
    lines: [[[-0.45, 0.66], [-0.45, -0.66]]],
    engines: [[-0.95, 0.15, 0.13], [-0.95, -0.15, 0.13]],
  },
  // A broad ray with two domes on its back.
  cruiser: {
    hull: mirrored([[1, 0], [0.75, 0.2], [0.3, 0.45], [-0.2, 0.7], [-0.55, 0.72], [-0.6, 0.4], [-0.9, 0.2], [-0.95, 0]]),
    mounts: [[0.35, 0, 0.14], [-0.2, 0, 0.16]],
    lines: [[[0.1, 0.4], [-0.45, 0.62]], [[0.1, -0.4], [-0.45, -0.62]]],
    engines: [[-0.9, 0.12, 0.12], [-0.9, -0.12, 0.12]],
  },
  // A lance through two bubble rings.
  planetCracker: {
    hull: mirrored([[1.25, 0], [1.05, 0.1], [-0.95, 0.1], [-0.95, 0]]),
    parts: [ring(-0.2, 0.52, 0.7, 0.45), ring(0.55, 0.22, 0.34, 0.6)],
    mounts: [[1.05, 0, 0.15], [-0.2, 0, 0.2]],
    engines: [[-0.95, 0, 0.14]],
  },
  // The leviathan: a long whale with great fins and flukes, domed guns along its spine.
  battleship: {
    hull: mirrored([[1.25, 0], [1.1, 0.15], [0.8, 0.3], [0.3, 0.42], [-0.3, 0.45], [-0.75, 0.35], [-1, 0.15], [-1.05, 0]]),
    parts: [...pair([[0.12, 0.42], [-0.2, 0.86], [-0.5, 0.86], [-0.4, 0.44]]), ...pair([[-0.85, 0.25], [-1.15, 0.6], [-1.22, 0.45], [-1, 0.1]])],
    mounts: [[0.75, 0, 0.1], [0.35, 0, 0.13], [-0.1, 0, 0.15], [-0.52, 0, 0.13]],
    engines: [[-1.03, 0.08, 0.1], [-1.03, -0.08, 0.1]],
  },
  // A space base: a broad disc under a great dome, ringed by a fin-edged halo.
  spaceBase: {
    hull: ellipse(0, 0, 0.72, 0.72, 20),
    parts: [ring(0, 0.84, 0.98, 0.45), ...pair([[0.2, 0.95], [0, 1.15], [-0.2, 0.95]]), [[-0.95, 0.2], [-1.15, 0], [-0.95, -0.2]]],
    mounts: [[0, 0, 0.36], [0.55, 0, 0.09]],
    engines: [[-0.72, 0, 0.07]],
  },
}
