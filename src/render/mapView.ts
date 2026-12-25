// The galaxy map's camera, view angle and screen size while a map is shown, for the minimap (which lives in the HTML layer).

import type { Camera } from './camera'
import type { ViewAngle } from './view'

export const mapView: { camera: Camera | null; view: ViewAngle | null; host: { width: number; height: number } | null } = { camera: null, view: null, host: null }
