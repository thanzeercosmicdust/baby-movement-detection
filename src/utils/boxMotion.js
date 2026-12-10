/**
 * Display-rate motion for detection boxes.
 * Inference is slower than the video, and each result describes an earlier frame.
 * The drawn box keeps the last speed so it stays with a fast subject instead of
 * easing toward a coordinate that is already behind.
 */

const EDGE_MIN = -0.2
const EDGE_MAX = 1.2
const MIN_VELOCITY_DT = 12
const MAX_VELOCITY_DT = 450
const MAX_PREDICT_MS = 240
const MAX_SPEED = 0.007
const FOLLOW_TAU = 12
const FOLLOW_SNAP = 0.1

function clampEdge(value) {
  return Math.max(EDGE_MIN, Math.min(EDGE_MAX, value))
}

function coordsOf(box) {
  return { x1: box.x1, y1: box.y1, x2: box.x2, y2: box.y2 }
}

function sameCoords(a, b) {
  return (
    Math.abs(a.x1 - b.x1) < 0.0001 &&
    Math.abs(a.y1 - b.y1) < 0.0001 &&
    Math.abs(a.x2 - b.x2) < 0.0001 &&
    Math.abs(a.y2 - b.y2) < 0.0001
  )
}

export function approachBox(current, target, dtMs, { tau = 36, snapDistance = 0.22 } = {}) {
  const goal = coordsOf(target)
  if (!current) return goal
  if (dtMs <= 0) return { x1: current.x1, y1: current.y1, x2: current.x2, y2: current.y2 }
  const dx = (goal.x1 + goal.x2) / 2 - (current.x1 + current.x2) / 2
  const dy = (goal.y1 + goal.y2) / 2 - (current.y1 + current.y2) / 2
  if (dx * dx + dy * dy > snapDistance * snapDistance) return goal
  const t = 1 - Math.exp(-dtMs / tau)
  return {
    x1: current.x1 + (goal.x1 - current.x1) * t,
    y1: current.y1 + (goal.y1 - current.y1) * t,
    x2: current.x2 + (goal.x2 - current.x2) * t,
    y2: current.y2 + (goal.y2 - current.y2) * t,
  }
}

/** Nudge the chase point along the last step so the box is not always behind the baby. */
export function leadTarget(previous, target, gain = 0.35, maxStep = 0.05) {
  if (!previous) return coordsOf(target)
  const shift = (key) => {
    const delta = target[key] - previous[key]
    const lead = Math.max(-maxStep, Math.min(maxStep, delta * gain))
    return clampEdge(target[key] + lead)
  }
  return { x1: shift('x1'), y1: shift('y1'), x2: shift('x2'), y2: shift('y2') }
}

function zeroVelocity() {
  return { x1: 0, y1: 0, x2: 0, y2: 0 }
}

function clampSpeed(value) {
  return Math.max(-MAX_SPEED, Math.min(MAX_SPEED, value))
}

function measureVelocity(previous, next, dt) {
  return {
    x1: clampSpeed((next.x1 - previous.x1) / dt),
    y1: clampSpeed((next.y1 - previous.y1) / dt),
    x2: clampSpeed((next.x2 - previous.x2) / dt),
    y2: clampSpeed((next.y2 - previous.y2) / dt),
  }
}

function blendVelocity(current, measured, alpha) {
  return {
    x1: current.x1 + (measured.x1 - current.x1) * alpha,
    y1: current.y1 + (measured.y1 - current.y1) * alpha,
    x2: current.x2 + (measured.x2 - current.x2) * alpha,
    y2: current.y2 + (measured.y2 - current.y2) * alpha,
  }
}

function centerShift(previous, next) {
  const dx = (next.x1 + next.x2) / 2 - (previous.x1 + previous.x2) / 2
  const dy = (next.y1 + next.y2) / 2 - (previous.y1 + previous.y2) / 2
  return Math.hypot(dx, dy)
}

/** Where the subject is now, given the box from an earlier frame and its speed (units per ms). */
export function predictBox(raw, velocity, ageMs) {
  const age = Math.max(0, Math.min(MAX_PREDICT_MS, ageMs))
  const speed = velocity || zeroVelocity()
  return {
    x1: clampEdge(raw.x1 + speed.x1 * age),
    y1: clampEdge(raw.y1 + speed.y1 * age),
    x2: clampEdge(raw.x2 + speed.x2 * age),
    y2: clampEdge(raw.y2 + speed.y2 * age),
  }
}

export function createBoxMotion() {
  return { tracks: new Map() }
}

export function advanceBoxMotion(state, targets, dtMs, now = performance.now()) {
  const list = Array.isArray(targets) ? targets : []
  const seen = new Set()
  const visual = []
  for (let index = 0; index < list.length; index += 1) {
    const target = list[index]
    if (!target || !Number.isFinite(target.x1)) continue
    const key = target.id == null ? `i${index}` : `id${target.id}`
    seen.add(key)
    const raw = coordsOf(target)
    const stamped = Number.isFinite(target.capturedAt) ? target.capturedAt : null
    let track = state.tracks.get(key)
    if (!track) {
      track = { raw, capturedAt: stamped ?? now, velocity: zeroVelocity(), rendered: raw }
      state.tracks.set(key, track)
    } else {
      const moved = !sameCoords(track.raw, raw)
      const capturedAt = stamped != null ? stamped : moved ? now : track.capturedAt
      if (moved || (stamped != null && stamped !== track.capturedAt)) {
        const dt = capturedAt - track.capturedAt
        if (moved && dt >= MIN_VELOCITY_DT && dt <= MAX_VELOCITY_DT) {
          const measured = measureVelocity(track.raw, raw, dt)
          const shift = centerShift(track.raw, raw)
          if (shift < 0.008) track.velocity = blendVelocity(track.velocity, zeroVelocity(), 0.7)
          else track.velocity = blendVelocity(track.velocity, measured, shift > 0.025 ? 0.9 : 0.65)
        } else if (dt > MAX_VELOCITY_DT) {
          track.velocity = zeroVelocity()
        }
        track.raw = raw
        track.capturedAt = capturedAt
      }
    }
    const predicted = predictBox(track.raw, track.velocity, now - track.capturedAt)
    const centerSpeed = Math.hypot(
      (track.velocity.x1 + track.velocity.x2) / 2,
      (track.velocity.y1 + track.velocity.y2) / 2,
    )
    const next =
      centerSpeed >= 0.00035
        ? predicted
        : approachBox(track.rendered, predicted, dtMs, { tau: FOLLOW_TAU, snapDistance: FOLLOW_SNAP })
    track.rendered = next
    visual.push({ ...target, ...next })
  }
  for (const key of state.tracks.keys()) {
    if (seen.has(key)) continue
    state.tracks.delete(key)
  }
  return visual
}

export function boxIsSelectable(box, mode) {
  return box?.id != null && (mode === 'idle' || mode === 'selected' || (mode === 'lost' && box.candidate))
}

export function hitDetectionBox(boxes, point, contentRect, mode) {
  if (!point || !boxes?.length || !contentRect?.width || !contentRect?.height) return null
  const x = (point.x - contentRect.x) / contentRect.width
  const y = (point.y - contentRect.y) / contentRect.height
  for (let index = boxes.length - 1; index >= 0; index -= 1) {
    const box = boxes[index]
    if (!boxIsSelectable(box, mode)) continue
    if (x >= box.x1 && x <= box.x2 && y >= box.y1 && y <= box.y2) return box
  }
  return null
}
