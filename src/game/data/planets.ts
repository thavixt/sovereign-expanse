import type { BuildingType, ClassicPlanetType, NewWorldType, PlanetSize, PlanetType, Terrain } from '../types'

/** Width (and height) of the surface grid. */
export const PLANET_SIZE_SIDE: Record<PlanetSize, number> = { small: 4, medium: 5, large: 6 }
/**
 * With `GameOptions.largeSurfaces` (new custom and online games): about twice the area of PLANET_SIZE_SIDE, so
 * buildings, Fortresses and rough ground can shape the ground a colony is fought over. Missions keep the classic sizes.
 */
export const LARGE_SURFACE_SIDE: Record<PlanetSize, number> = { small: 6, medium: 7, large: 8 }
/** The side of a planet's square surface. */
export const surfaceSide = (size: PlanetSize, large = false): number => (large ? LARGE_SURFACE_SIDE : PLANET_SIZE_SIDE)[size]

export const PLANET_SIZE_WEIGHTS: Record<PlanetSize, number> = { small: 4, medium: 4, large: 2 }

/** Max population per buildable tile. Gas giants can't be colonised in v1. */
export const HABITABILITY: Record<PlanetType, number> = {
  terran: 1.0,
  ocean: 0.8,
  desert: 0.6,
  ice: 0.4,
  barren: 0.2,
  gas: 0,
  volcanic: 0.3,
  toxic: 0.1,
  verdant: 0.8,
  crystal: 0.3,
}

export const COLONISABLE: Record<PlanetType, boolean> = {
  terran: true,
  ocean: true,
  desert: true,
  ice: true,
  barren: true,
  gas: false,
  volcanic: true,
  toxic: true,
  verdant: true,
  crystal: true,
}

/**
 * Planet type odds by orbit zone: hot inner orbits, a temperate middle and cold outer
 * orbits. A system's orbits are spread over the three zones by position. With one planet per
 * system (PLANETS_PER_SYSTEM) every planet is in the middle zone, whose odds are even (18% each
 * livable type, 10% gas giants) so every species finds about as many of its best worlds.
 */
export const PLANET_TYPE_WEIGHTS: Record<'inner' | 'middle' | 'outer', Record<ClassicPlanetType, number>> = {
  inner: { terran: 0.5, ocean: 0.3, desert: 4, ice: 0, barren: 4, gas: 0.5 },
  middle: { terran: 9, ocean: 9, desert: 9, ice: 9, barren: 9, gas: 5 },
  outer: { terran: 0.2, ocean: 0.5, desert: 0.3, ice: 3.5, barren: 2, gas: 4 },
}

export const TERRAIN_WEIGHTS: Record<Exclude<PlanetType, 'gas'>, Record<Terrain, number>> = {
  terran: { plain: 7, ore: 1.5, rough: 1.5 },
  ocean: { plain: 6, ore: 1, rough: 3 },
  desert: { plain: 6, ore: 2.5, rough: 2 },
  ice: { plain: 5.5, ore: 2, rough: 3 },
  barren: { plain: 4.5, ore: 3.5, rough: 3 },
  // Mostly ore and rock: a few great Mines, little room to grow.
  volcanic: { plain: 3.5, ore: 4, rough: 3.5 },
  toxic: { plain: 5, ore: 2, rough: 3 },
  // Rich but crowded: dense growth covers much of the ground.
  verdant: { plain: 4.5, ore: 1, rough: 4.5 },
  crystal: { plain: 5, ore: 2.5, rough: 2.5 },
}

/** Map / UI colour of each planet type (0xRRGGBB). */
export const PLANET_COLORS: Record<PlanetType, number> = {
  terran: 0x4ade80,
  ocean: 0x38bdf8,
  desert: 0xfbbf24,
  ice: 0xe0f2fe,
  barren: 0xa8a29e,
  gas: 0xc4b5fd,
  volcanic: 0xf97316,
  toxic: 0xbef264,
  verdant: 0x15803d,
  crystal: 0xe879f9,
}

/**
 * In a game with `newWorlds` (setup.ts), the chance that a livable planet outside the home systems becomes each of the
 * newer types instead, drawn from a stream of their own after the galaxy is made, so the rest of it stays the same.
 * Crystal worlds are rare.
 */
export const NEW_WORLD_ODDS: Record<NewWorldType, number> = { volcanic: 0.09, toxic: 0.08, verdant: 0.09, crystal: 0.03 }

/** What a world's type adds to one kind of building on it (economy.ts): Mines on volcanic worlds, Habitat Domes' housing on verdant ones, Research Labs on crystal ones. */
export const PLANET_BONUS: Partial<Record<PlanetType, { building: BuildingType; amount: number }>> = {
  volcanic: { building: 'mine', amount: 0.5 },
  verdant: { building: 'habitatDome', amount: 1 },
  crystal: { building: 'researchLab', amount: 1 },
}
