/** Normalized boxes and the point used for boundary tests. Boxes are fractions of the frame. */

export function sameTrackId(a, b) {
  return a != null && b != null && String(a) === String(b)
}

export function boxArea(box) {
  return Math.max(0, box.x2 - box.x1) * Math.max(0, box.y2 - box.y1)
}

export function normalizeBox(box, frameWidth, frameHeight) {
  if (!box || !frameWidth || !frameHeight) return null
  return {
    id: box.id ?? null,
    conf: box.conf ?? 0,
    name: box.name || 'person',
    x1: box.x1 / frameWidth,
    y1: box.y1 / frameHeight,
    x2: box.x2 / frameWidth,
    y2: box.y2 / frameHeight,
  }
}

export function peopleFromBoxes(boxes, frameWidth, frameHeight) {
  if (!Array.isArray(boxes) || !frameWidth || !frameHeight) return []
  return boxes.map((box) => normalizeBox(box, frameWidth, frameHeight)).filter(Boolean)
}

/** `center` is the default. `bottom` is the bottom-center of the box, for a later reference change. */
export function referencePoint(box, mode = 'center') {
  if (!box) return null
  const x = (box.x1 + box.x2) / 2
  const y = mode === 'bottom' ? box.y2 : (box.y1 + box.y2) / 2
  return { x, y }
}

export function formatTrackId(id) {
  if (id == null || id === '') return '—'
  const text = String(id)
  return text.length >= 3 ? text : text.padStart(3, '0')
}

export function largestBox(boxes) {
  if (!boxes?.length) return null
  return boxes.reduce((best, box) => (boxArea(box) > boxArea(best) ? box : best))
}
