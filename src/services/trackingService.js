/**
 * Live frames use YOLO detection plus the package's ByteTrack (`bytetrack.yaml`).
 * This file only collects person boxes. Identity decisions stay in objectTracker.js.
 * Demo frames are not sent here.
 */
import { resetYoloTracker, trackFrame } from './yoloService.js'

export const TRACKER_CONFIG = 'bytetrack.yaml'

export function listPeople(results) {
  const boxes = Array.isArray(results?.boxes) ? results.boxes : []
  return boxes
    .filter((box) => {
      const name = String(box?.name || '').toLowerCase()
      if (name) return name === 'person'
      return box?.cls === 0
    })
    .map((box) => ({
      id: box.id ?? null,
      x1: box.x1,
      y1: box.y1,
      x2: box.x2,
      y2: box.y2,
      conf: box.conf ?? 0,
      cls: box.cls,
      name: 'person',
    }))
}

export async function trackPeople(image, options) {
  const results = await trackFrame(image, { tracker: TRACKER_CONFIG, ...options })
  return { results, people: listPeople(results) }
}

export { resetYoloTracker }
