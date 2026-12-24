// The galaxy map's camera while a map is shown, for the minimap (which lives in the HTML layer).

import type { Camera } from './camera'

export const mapView: { camera: Camera | null } = { camera: null }
