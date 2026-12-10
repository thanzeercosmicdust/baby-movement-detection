/** Geometry and boundary-event logic. Coordinates are normalized to the video frame (0–1) unless noted. */

export const BOUNDARY_ENTER_MESSAGE = 'CRITICAL ALERT: BABY ENTERED THE MONITORING BOUNDARY'
export const BOUNDARY_LEAVE_MESSAGE = 'CRITICAL ALERT: BABY LEFT THE MONITORING BOUNDARY'

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

export function pointInRect(point, rect) {
  return (
    point.x >= rect.x &&
    point.x <= rect.x + rect.width &&
    point.y >= rect.y &&
    point.y <= rect.y + rect.height
  )
}

/**
 * `circle.r` is a fraction of the frame width.
 * `aspect` is videoWidth / videoHeight, so a circle stays circular in pixel space.
 */
export function pointInCircle(point, circle, aspect) {
  const safeAspect = aspect > 0 ? aspect : 1
  const dx = point.x - circle.cx
  const dy = (point.y - circle.cy) / safeAspect
  return dx * dx + dy * dy <= circle.r * circle.r + 1e-10
}

export function pointInPolygon(point, points) {
  if (!points || points.length < 3) return false
  let inside = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const xi = points[i].x
    const yi = points[i].y
    const xj = points[j].x
    const yj = points[j].y
    const crossesY = yi > point.y !== yj > point.y
    if (!crossesY) continue
    const xCross = ((xj - xi) * (point.y - yi)) / (yj - yi) + xi
    if (point.x < xCross) inside = !inside
  }
  return inside
}

/**
 * Signed side of a point against the directed line a -> b.
 * +1 is to the left of the direction of travel, -1 is to the right, 0 is on the line.
 * Y increases downward, matching the video and the canvas.
 */
export function signedSide(point, a, b) {
  const value = (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x)
  if (Math.abs(value) < 1e-8) return 0
  return value > 0 ? 1 : -1
}

function segmentsIntersect(p1, p2, p3, p4) {
  const d1 = signedSide(p3, p1, p2)
  const d2 = signedSide(p4, p1, p2)
  const d3 = signedSide(p1, p3, p4)
  const d4 = signedSide(p2, p3, p4)
  return d1 * d2 < 0 && d3 * d4 < 0
}

/** New side (+1 or -1) when prev -> curr crosses the finite segment, otherwise 0. */
export function lineCrossingSide(prev, curr, a, b) {
  if (!prev || !curr) return 0
  const before = signedSide(prev, a, b)
  const after = signedSide(curr, a, b)
  if (before === 0 || after === 0 || before === after) return 0
  if (!segmentsIntersect(prev, curr, a, b)) return 0
  return after
}

export function isClosedShape(shape) {
  return shape.type === 'rect' || shape.type === 'circle' || shape.type === 'polygon'
}

export function isPointInsideShape(point, shape, aspect) {
  if (shape.type === 'rect') return pointInRect(point, shape)
  if (shape.type === 'circle') return pointInCircle(point, shape, aspect)
  if (shape.type === 'polygon') return pointInPolygon(point, shape.points)
  return false
}

export function createBoundaryState() {
  return {
    confirmedInside: null,
    pendingInside: null,
    pendingCount: 0,
    lines: {},
    ignoreLineJump: false,
    lastAlertAt: {},
    lastPoint: null,
    activeShapeId: null,
  }
}

export function noteBoundaryGap(state) {
  state.ignoreLineJump = true
  state.lastPoint = null
}

function canAlert(state, key, cooldownMs, now) {
  const previous = state.lastAlertAt[key]
  if (previous != null && now - previous < cooldownMs) return false
  state.lastAlertAt[key] = now
  return true
}

function updateInside(state, inside, settings, now, boundaryName) {
  const events = []
  const needed = Math.max(1, settings.confirmFrames || 1)

  if (state.pendingInside !== inside) {
    state.pendingInside = inside
    state.pendingCount = 1
  } else {
    state.pendingCount += 1
  }

  if (state.pendingCount < needed) return events

  const previous = state.confirmedInside
  if (previous === inside) return events

  state.confirmedInside = inside
  if (previous === null) return events

  const mode = settings.mode || 'both'
  const entered = inside === true
  const left = inside === false
  const name = boundaryName || 'monitoring boundary'
  if (entered && (mode === 'enter' || mode === 'both') && canAlert(state, 'enter', settings.cooldownMs, now)) {
    events.push({
      type: 'enter',
      level: 'critical',
      priority: 'critical',
      boundaryName: name,
      message: BOUNDARY_ENTER_MESSAGE,
    })
  }
  if (left && (mode === 'leave' || mode === 'both') && canAlert(state, 'leave', settings.cooldownMs, now)) {
    events.push({
      type: 'leave',
      level: 'critical',
      priority: 'critical',
      boundaryName: name,
      message: BOUNDARY_LEAVE_MESSAGE,
    })
  }
  return events
}

function lineEndpoints(shape) {
  if (!shape.points || shape.points.length < 2) return null
  return [shape.points[0], shape.points[1]]
}

function updateLines(state, point, shapes, settings, now) {
  const events = []
  const needed = Math.max(1, settings.confirmFrames || 1)
  const gap = state.ignoreLineJump
  const seen = new Set()

  for (const shape of shapes) {
    if (shape.type !== 'line') continue
    const ends = lineEndpoints(shape)
    if (!ends) continue
    const [a, b] = ends
    seen.add(shape.id)
    const side = signedSide(point, a, b)

    let entry = state.lines[shape.id]
    if (!entry) {
      entry = { confirmed: null, pending: null, count: 0, lastPoint: null }
      state.lines[shape.id] = entry
    }

    const previousPoint = entry.lastPoint
    if (point) entry.lastPoint = point
    if (side === 0) continue

    if (entry.confirmed == null) {
      if (entry.pending !== side) {
        entry.pending = side
        entry.count = 1
      } else {
        entry.count += 1
      }
      if (entry.count >= needed) {
        entry.confirmed = side
        entry.pending = null
        entry.count = 0
      }
      continue
    }

    if (gap) {
      if (side !== entry.confirmed) {
        if (entry.pending !== side) {
          entry.pending = side
          entry.count = 1
        } else {
          entry.count += 1
        }
      } else {
        entry.pending = null
        entry.count = 0
      }
    } else {
      const crossed = previousPoint ? lineCrossingSide(previousPoint, point, a, b) : 0
      if (crossed !== 0) {
        if (entry.pending !== crossed) {
          entry.pending = crossed
          entry.count = 1
        } else {
          entry.count += 1
        }
      } else if (entry.pending && side === entry.pending) {
        entry.count += 1
      } else {
        entry.pending = null
        entry.count = 0
      }
    }

    if (!entry.pending || entry.count < needed || entry.confirmed === entry.pending) continue

    const nextSide = entry.pending
    entry.confirmed = nextSide
    entry.pending = null
    entry.count = 0

    const mode = settings.mode || 'both'
    const entered = nextSide > 0
    const left = nextSide < 0
    const key = `line:${shape.id}:${entered ? 'enter' : 'leave'}`
    const boundaryName = shapeLabel(shape, shapes)
    if (entered && (mode === 'enter' || mode === 'both') && canAlert(state, key, settings.cooldownMs, now)) {
      events.push({
        type: 'line_cross',
        level: 'critical',
        priority: 'critical',
        boundaryName,
        message: BOUNDARY_ENTER_MESSAGE,
      })
    }
    if (left && (mode === 'leave' || mode === 'both') && canAlert(state, key, settings.cooldownMs, now)) {
      events.push({
        type: 'line_cross',
        level: 'critical',
        priority: 'critical',
        boundaryName,
        message: BOUNDARY_LEAVE_MESSAGE,
      })
    }
  }

  for (const id of Object.keys(state.lines)) {
    if (!seen.has(id)) delete state.lines[id]
  }
  state.ignoreLineJump = false
  return events
}

/**
 * Update boundary memory from one detection.
 * `point` is the normalized box center, or null when nobody is detected.
 * A null point does not count as leaving. The caller decides when detection loss is an alert.
 */
function shapeLabel(shape, shapes) {
  if (!shape) return 'monitoring boundary'
  if (shape.name) return shape.name
  const index = (shapes || []).findIndex((item) => item.id === shape.id)
  const titles = { rect: 'Rectangle', circle: 'Circle', polygon: 'Polygon', line: 'Line' }
  return `${titles[shape.type] || 'Boundary'} ${index >= 0 ? index + 1 : ''}`.trim()
}

function deepInside(point, shape, aspect, margin) {
  if (shape.type === 'rect') {
    const inner = {
      x: shape.x + margin,
      y: shape.y + margin,
      width: shape.width - margin * 2,
      height: shape.height - margin * 2,
    }
    if (inner.width <= 0 || inner.height <= 0) return pointInRect(point, shape)
    return pointInRect(point, inner)
  }
  if (shape.type === 'circle') {
    if (shape.r <= margin) return pointInCircle(point, shape, aspect)
    return pointInCircle(point, { ...shape, r: shape.r - margin }, aspect)
  }
  if (shape.type === 'polygon') {
    return pointInPolygon(point, shape.points) && polygonEdgeDistance(point, shape.points) > margin
  }
  return false
}

function inExpanded(point, shape, aspect, margin) {
  if (shape.type === 'rect') {
    return pointInRect(point, {
      x: shape.x - margin,
      y: shape.y - margin,
      width: shape.width + margin * 2,
      height: shape.height + margin * 2,
    })
  }
  if (shape.type === 'circle') return pointInCircle(point, { ...shape, r: shape.r + margin }, aspect)
  if (shape.type === 'polygon') {
    if (pointInPolygon(point, shape.points)) return true
    return polygonEdgeDistance(point, shape.points) <= margin
  }
  return false
}

function pointSegmentDistance(point, a, b) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length = dx * dx + dy * dy
  if (length === 0) return Math.hypot(point.x - a.x, point.y - a.y)
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length))
  return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy))
}

function polygonEdgeDistance(point, points) {
  let min = Infinity
  for (let i = 0; i < points.length; i += 1) {
    min = Math.min(min, pointSegmentDistance(point, points[i], points[(i + 1) % points.length]))
  }
  return min
}

function observeInside(point, shapes, aspect, margin, previousInside) {
  if (!margin) {
    const shape = shapes.find((item) => isPointInsideShape(point, item, aspect)) || null
    return { inside: Boolean(shape), shape }
  }
  const deep = shapes.find((item) => deepInside(point, item, aspect, margin)) || null
  if (deep) return { inside: true, shape: deep }
  const near = shapes.filter((item) => inExpanded(point, item, aspect, margin))
  if (near.length === 0) return { inside: false, shape: null }
  if (previousInside != null) {
    const strict = near.find((item) => isPointInsideShape(point, item, aspect)) || near[0]
    return { inside: previousInside, shape: previousInside ? strict : null }
  }
  const strict = near.find((item) => isPointInsideShape(point, item, aspect)) || null
  return { inside: Boolean(strict), shape: strict }
}

/** True when both ends are outside a shape but the path between them cuts through it. */
export function segmentPassesThrough(prev, curr, shape, aspect) {
  if (!prev || !curr || !shape) return false
  if (isPointInsideShape(prev, shape, aspect) || isPointInsideShape(curr, shape, aspect)) return false
  for (let step = 1; step <= 4; step += 1) {
    const t = step / 5
    const point = { x: prev.x + (curr.x - prev.x) * t, y: prev.y + (curr.y - prev.y) * t }
    if (isPointInsideShape(point, shape, aspect)) return true
  }
  return false
}

function passThroughEvents(state, point, shapes, aspect, settings, now) {
  if (!state.lastPoint) return []
  const travel = Math.hypot(point.x - state.lastPoint.x, point.y - state.lastPoint.y)
  const minimum = Math.max(0.02, (settings.hysteresis || 0) * 2)
  if (travel < minimum) return []
  const events = []
  const mode = settings.mode || 'both'
  for (const shape of shapes) {
    if (!segmentPassesThrough(state.lastPoint, point, shape, aspect)) continue
    const boundaryName = shapeLabel(shape, shapes)
    if ((mode === 'enter' || mode === 'both') && canAlert(state, `pass:${shape.id}:enter`, settings.cooldownMs, now)) {
      events.push({
        type: 'enter',
        level: 'critical',
        priority: 'critical',
        boundaryName,
        message: BOUNDARY_ENTER_MESSAGE,
      })
    }
    if ((mode === 'leave' || mode === 'both') && canAlert(state, `pass:${shape.id}:leave`, settings.cooldownMs, now)) {
      events.push({
        type: 'leave',
        level: 'critical',
        priority: 'critical',
        boundaryName,
        message: BOUNDARY_LEAVE_MESSAGE,
      })
    }
  }
  return events
}

export function evaluateBoundaries(state, input) {
  const { point, shapes, aspect = 1, settings, now } = input
  const cooldownMs = settings.cooldownMs ?? 8000
  const armed = { ...settings, cooldownMs }
  if (!point) return []

  const events = []
  const closed = (shapes || []).filter(isClosedShape)
  if (closed.length === 0) {
    state.confirmedInside = null
    state.pendingInside = null
    state.pendingCount = 0
    state.activeShapeId = null
  } else {
    const margin = settings.hysteresis || 0
    const observed = observeInside(point, closed, aspect, margin, state.confirmedInside)
    const leaving = closed.find((shape) => shape.id === state.activeShapeId) || observed.shape
    const boundaryName = shapeLabel(observed.inside ? observed.shape : leaving, closed)
    events.push(...passThroughEvents(state, point, closed, aspect, armed, now))
    events.push(...updateInside(state, observed.inside, armed, now, boundaryName))
    if (state.confirmedInside) state.activeShapeId = observed.shape?.id || state.activeShapeId
    if (state.confirmedInside === false) state.activeShapeId = null
  }
  state.lastPoint = point
  events.push(...updateLines(state, point, shapes || [], armed, now))
  return events
}
