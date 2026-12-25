// The galaxy map's camera and view angle while a map is shown, for the minimap (which lives in the HTML layer).

import type { Camera } from './camera'
import type { ViewAngle } from './view'

export const mapView: { camera: Camera | null; view: ViewAngle | null } = { camera: null, view: null }
