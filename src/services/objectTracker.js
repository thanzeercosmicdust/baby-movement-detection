/**
 * Identity lock on top of tracker ids.
 * YOLO only proposes person boxes. This module never replaces a locked id with a different one.
 * During a short gap it coasts with the last velocity. That prediction is not a new detection.
 */
import { trackingLostMessage } from '../utils/alertUtils.js'
import { largestBox, sameTrackId } from '../utils/trackingUtils.js'

export function createTrackerState() {
  return {
    mode: 'idle',
    selectedId: null,
    lockedId: null,
    box: null,
    velocity: { x: 0, y: 0 },
    misses: 0,
    trackingConfidence: 0,
    detectionConfidence: null,
    lastSeenAt: null,
    lostAt: null,
    lostAlerted: false,
    followId: null,
    people: [],
  }
}

function copyBox(box, extra) {
  return { ...box, ...extra }
}

function centerOf(box) {
  return { x: (box.x1 + box.x2) / 2, y: (box.y1 + box.y2) / 2 }
}

export function selectTrack(state, id) {
  if (id == null) return { ok: false, reason: 'That detection has no track id yet.' }
  if (state.lockedId != null && state.mode !== 'lost') {
    return { ok: false, reason: 'Unlock the baby before selecting a different person.' }
  }
  state.selectedId = id
  if (state.mode !== 'lost') state.mode = 'selected'
  return { ok: true }
}

export function lockTrack(state, settings = {}) {
  if (state.selectedId == null) return { ok: false, reason: 'Select a baby box first.' }
  const person = state.people.find((box) => sameTrackId(box.id, state.selectedId))
  if (!person) return { ok: false, reason: 'The selected box is not in the current frame.' }
  const minConf = settings.trackingMin ?? 0.35
  state.lockedId = person.id
  state.box = copyBox(person, { predicted: false })
  state.velocity = { x: 0, y: 0 }
  state.misses = 0
  state.lostAlerted = false
  state.lostAt = null
  state.lastSeenAt = Date.now()
  state.detectionConfidence = person.conf ?? null
  state.trackingConfidence = person.conf ?? 0
  state.mode = (person.conf ?? 0) < minConf ? 'uncertain' : 'locked'
  return { ok: true }
}

export function unlockTrack(state) {
  state.lockedId = null
  state.misses = 0
  state.velocity = { x: 0, y: 0 }
  state.lostAlerted = false
  state.lostAt = null
  state.trackingConfidence = 0
  const selected = state.people.find((box) => sameTrackId(box.id, state.selectedId))
  state.box = selected ? copyBox(selected, { predicted: false }) : null
  state.mode = state.selectedId != null ? 'selected' : 'idle'
  return { ok: true }
}

export function resetTrack(state) {
  const fresh = createTrackerState()
  Object.keys(state).forEach((key) => {
    delete state[key]
  })
  Object.assign(state, fresh)
  return { ok: true }
}

export function reacquireTrack(state, settings = {}) {
  if (state.lockedId == null) return { ok: false, reason: 'No baby is locked.' }
  const person = state.people.find((box) => sameTrackId(box.id, state.lockedId))
  if (!person) {
    return { ok: false, reason: 'The locked track is not in this frame. Select the baby and lock again.' }
  }
  return lockOnto(state, person, settings)
}

function lockOnto(state, person, settings) {
  const minConf = settings.trackingMin ?? 0.35
  state.selectedId = person.id
  state.lockedId = person.id
  state.box = copyBox(person, { predicted: false })
  state.velocity = { x: 0, y: 0 }
  state.misses = 0
  state.lostAlerted = false
  state.lostAt = null
  state.lastSeenAt = Date.now()
  state.detectionConfidence = person.conf ?? null
  state.trackingConfidence = person.conf ?? 0
  state.mode = (person.conf ?? 0) < minConf ? 'uncertain' : 'locked'
  return { ok: true }
}

function rememberVelocity(state, match) {
  if (!state.box || state.box.predicted) return
  const previous = centerOf(state.box)
  const next = centerOf(match)
  state.velocity = {
    x: clampDelta(next.x - previous.x),
    y: clampDelta(next.y - previous.y),
  }
}

function stampSeen(now) {
  return now > 1e11 ? now : Date.now()
}

function clampDelta(value) {
  return Math.max(-0.35, Math.min(0.35, value))
}

function coastBox(box, velocity) {
  return {
    ...box,
    x1: box.x1 + velocity.x,
    y1: box.y1 + velocity.y,
    x2: box.x2 + velocity.x,
    y2: box.y2 + velocity.y,
    predicted: true,
  }
}

/**
 * `people` are normalized person boxes with tracker ids.
 * Returns the boxes to draw. A lock hides every id except the locked one
 * until tracking is lost, when other people are shown so a new lock can be confirmed.
 */
export function updateTracks(state, people, now = Date.now(), settings = {}) {
  const list = Array.isArray(people) ? people.filter((box) => box && Number.isFinite(box.x1)) : []
  state.people = list
  const coastFrames = settings.coastFrames ?? 8
  const minConf = settings.trackingMin ?? 0.35
  const events = []

  if (state.lockedId == null) {
    const selected = list.find((box) => sameTrackId(box.id, state.selectedId)) || null
    let focus = selected
    if (state.selectedId == null) {
      const previous = list.find((box) => sameTrackId(box.id, state.followId)) || null
      if (previous) focus = previous
      else if (state.followId == null) focus = largestBox(list)
      else focus = null
    }
    if (focus) state.followId = focus.id
    state.box = focus ? copyBox(focus, { predicted: false }) : null
    state.mode = state.selectedId != null ? 'selected' : 'idle'
    state.detectionConfidence = focus?.conf ?? null
    state.trackingConfidence = focus ? 1 : 0
    state.misses = focus ? 0 : state.misses
    if (focus) state.lastSeenAt = stampSeen(now)
    return {
      mode: state.mode,
      lockedId: null,
      measured: Boolean(focus),
      events,
      display: list.map((box) =>
        copyBox(box, {
          selected: sameTrackId(box.id, state.selectedId),
          predicted: false,
        }),
      ),
    }
  }

  const match = list.find((box) => sameTrackId(box.id, state.lockedId)) || null
  if (match) {
    rememberVelocity(state, match)
    state.box = copyBox(match, { predicted: false })
    state.misses = 0
    state.lastSeenAt = stampSeen(now)
    state.detectionConfidence = match.conf ?? null
    state.trackingConfidence = match.conf ?? 0
    state.lostAlerted = false
    state.lostAt = null
    const low = (match.conf ?? 0) < minConf
    state.mode = low ? 'uncertain' : 'locked'
    return {
      mode: state.mode,
      lockedId: state.lockedId,
      measured: !low,
      events,
      display: [copyBox(state.box, { selected: true, predicted: false, uncertain: low })],
    }
  }

  state.misses += 1
  if (state.box) state.box = coastBox(state.box, state.velocity)
  const confidence = Math.max(0, 1 - state.misses / (coastFrames + 1))
  state.trackingConfidence = confidence
  state.detectionConfidence = null

  if (state.misses <= coastFrames) {
    state.mode = 'uncertain'
    return {
      mode: 'uncertain',
      lockedId: state.lockedId,
      measured: false,
      events,
      display: state.box ? [copyBox(state.box, { selected: true, predicted: true, uncertain: true })] : [],
    }
  }

  state.mode = 'lost'
  state.trackingConfidence = 0
  if (!state.lostAlerted) {
    state.lostAlerted = true
    state.lostAt = stampSeen(now)
    events.push({
      type: 'tracking_lost',
      level: 'warning',
      priority: 'high',
      lostAt: state.lostAt,
      lastSeenAt: state.lastSeenAt,
      message: trackingLostMessage(state.lostAt, state.lastSeenAt),
    })
  }
  const others = list
    .filter((box) => !sameTrackId(box.id, state.lockedId))
    .map((box) =>
      copyBox(box, {
        candidate: true,
        selected: sameTrackId(box.id, state.selectedId),
        predicted: false,
      }),
    )
  return {
    mode: 'lost',
    lockedId: state.lockedId,
    measured: false,
    events,
    display: [...(state.box ? [copyBox(state.box, { selected: true, predicted: true, lost: true })] : []), ...others],
  }
}
