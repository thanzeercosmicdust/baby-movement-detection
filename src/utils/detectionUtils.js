/** Frame mapping, person-box selection, and movement / possible-wake tracking. */

export const BOUNDARY_COLORS = ['#3ecf8e', '#f0b429', '#7eb6ff', '#e36a9a', '#c9a0ff', '#9ad7c4']

export const MOVEMENT_LABELS = {
  no_baby: 'No baby detected',
  detected: 'Baby detected',
  still: 'Baby relatively still',
  moving: 'Baby moving',
  possible_wake: 'Possible wake-up / significant movement',
}

export const DEFAULT_SETTINGS = {
  mode: 'both',
  confirmFrames: 3,
  cooldownMs: 8000,
  lossGraceMs: 1500,
  alertOnDetectionLoss: true,
  inferenceFps: 12,
  confidence: 0.35,
  sensitivity: 'medium',
  stillDurationMs: 1500,
  wakeDurationMs: 800,
  soundEnabled: true,
  notificationsEnabled: false,
  trackPoint: 'center',
  trackingMin: 0.35,
  coastFrames: 8,
  hysteresis: 0.02,
  smooth: true,
}

export function findPersonClassId(names) {
  if (!names) return 0
  for (const [id, name] of Object.entries(names)) {
    if (String(name).toLowerCase() === 'person') return Number(id)
  }
  return 0
}

export function selectPerson(results) {
  const boxes = Array.isArray(results?.boxes) ? results.boxes : []
  const people = boxes.filter((box) => {
    const name = String(box?.name || '').toLowerCase()
    if (name) return name === 'person'
    return box?.cls === 0
  })
  people.sort((a, b) => {
    const areaA = Math.max(0, a.x2 - a.x1) * Math.max(0, a.y2 - a.y1)
    const areaB = Math.max(0, b.x2 - b.x1) * Math.max(0, b.y2 - b.y1)
    return areaB - areaA || (b.conf || 0) - (a.conf || 0)
  })
  return {
    person: people[0] || null,
    count: people.length,
  }
}

export function boxCenterNormalized(box, frameWidth, frameHeight) {
  if (!box || !frameWidth || !frameHeight) return null
  return {
    x: (box.x1 + box.x2) / 2 / frameWidth,
    y: (box.y1 + box.y2) / 2 / frameHeight,
  }
}

/** Letterboxed video rectangle inside a container. Scale is display pixels per video pixel. */
export function getVideoContentRect(containerWidth, containerHeight, videoWidth, videoHeight) {
  if (!containerWidth || !containerHeight) {
    return { x: 0, y: 0, width: 1, height: 1, scale: 1 }
  }
  if (!videoWidth || !videoHeight) {
    return { x: 0, y: 0, width: containerWidth, height: containerHeight, scale: 1 }
  }
  const videoAspect = videoWidth / videoHeight
  const containerAspect = containerWidth / containerHeight
  if (containerAspect > videoAspect) {
    const height = containerHeight
    const width = height * videoAspect
    return {
      x: (containerWidth - width) / 2,
      y: 0,
      width,
      height,
      scale: width / videoWidth,
    }
  }
  const width = containerWidth
  const height = width / videoAspect
  return {
    x: 0,
    y: (containerHeight - height) / 2,
    width,
    height,
    scale: width / videoWidth,
  }
}

export function stageToNormalized(x, y, rect) {
  if (!rect?.width || !rect?.height) return null
  return {
    x: (x - rect.x) / rect.width,
    y: (y - rect.y) / rect.height,
  }
}

export function normalizedToStage(nx, ny, rect) {
  return {
    x: rect.x + nx * rect.width,
    y: rect.y + ny * rect.height,
  }
}

export function pointerInsideContent(point, rect) {
  return (
    point.x >= rect.x &&
    point.x <= rect.x + rect.width &&
    point.y >= rect.y &&
    point.y <= rect.y + rect.height
  )
}

export function speedThresholds(sensitivity) {
  const scale = sensitivity === 'low' ? 1.75 : sensitivity === 'high' ? 0.55 : 1
  return {
    still: 0.055 * scale,
    move: 0.09 * scale,
    wake: 0.28 * scale,
  }
}

export function frameDistance(a, b, aspect) {
  const safeAspect = aspect > 0 ? aspect : 1
  const dx = a.x - b.x
  const dy = (a.y - b.y) / safeAspect
  return Math.hypot(dx, dy)
}

export function createMovementState() {
  return {
    lastPoint: null,
    lastTime: null,
    status: 'no_baby',
    stillSince: null,
    movingSince: null,
    wakeSince: null,
    wakeAlerted: false,
    lostSince: null,
    lossAlerted: false,
    lastLossAlertAt: null,
    smoothedSpeed: null,
    lastSpeed: 0,
  }
}

export function noteMovementGap(state) {
  state.lastPoint = null
  state.lastTime = null
  state.stillSince = null
  state.movingSince = null
  state.wakeSince = null
  state.smoothedSpeed = null
}

export function evaluateMovement(state, point, now, settings) {
  const thresholds = speedThresholds(settings.sensitivity)
  const stillDuration = settings.stillDurationMs ?? 1500
  const wakeDuration = settings.wakeDurationMs ?? 800
  const moveHold = 300
  const grace = settings.lossGraceMs ?? 1500
  const cooldown = settings.cooldownMs ?? 8000
  const aspect = settings.aspect || 1
  let event = null

  if (!point) {
    if (!state.lastPoint && state.status === 'no_baby') {
      return { status: 'no_baby', event: null, speed: 0 }
    }
    if (state.lostSince == null) state.lostSince = now
    if (now - state.lostSince < grace) {
      return { status: state.status, event: null, speed: 0 }
    }
    state.status = 'no_baby'
    state.lastPoint = null
    state.lastTime = null
    state.stillSince = null
    state.movingSince = null
    state.wakeSince = null
    state.wakeAlerted = false
    if (!state.lossAlerted && settings.alertOnDetectionLoss !== false && !settings.suppressLoss) {
      state.lossAlerted = true
      if (state.lastLossAlertAt == null || now - state.lastLossAlertAt >= cooldown) {
        state.lastLossAlertAt = now
        event = {
          type: 'detection_lost',
          level: 'warning',
          message: 'Baby detection lost.',
        }
      }
    }
    return { status: 'no_baby', event, speed: 0 }
  }

  state.lostSince = null
  state.lossAlerted = false

  let speed = 0
  if (state.lastPoint && state.lastTime && now > state.lastTime) {
    const distance = frameDistance(state.lastPoint, point, aspect)
    speed = distance / ((now - state.lastTime) / 1000)
  }
  if (settings.smooth) {
    state.smoothedSpeed = state.smoothedSpeed == null ? speed : state.smoothedSpeed * 0.65 + speed * 0.35
    speed = state.smoothedSpeed
  }
  state.lastSpeed = speed
  state.lastPoint = point
  state.lastTime = now

  if (speed >= thresholds.wake) {
    if (state.wakeSince == null) state.wakeSince = now
  } else {
    state.wakeSince = null
    if (speed < thresholds.move) state.wakeAlerted = false
  }

  if (speed >= thresholds.move && speed < thresholds.wake) {
    if (state.movingSince == null) state.movingSince = now
  } else if (speed < thresholds.move) {
    state.movingSince = null
  }

  if (speed <= thresholds.still) {
    if (state.stillSince == null) state.stillSince = now
  } else {
    state.stillSince = null
  }

  const wakeHeld = state.wakeSince != null && now - state.wakeSince >= wakeDuration
  const movingHeld = state.movingSince != null && now - state.movingSince >= moveHold
  const stillHeld = state.stillSince != null && now - state.stillSince >= stillDuration

  if (wakeHeld) {
    state.status = 'possible_wake'
    if (!state.wakeAlerted) {
      state.wakeAlerted = true
      event = {
        type: 'movement',
        level: 'warning',
        message:
          'Significant movement detected. This is a possible wake-up indicator, not confirmation the baby is awake.',
      }
    }
  } else if (movingHeld || (speed >= thresholds.wake && !wakeHeld)) {
    state.status = 'moving'
  } else if (stillHeld) {
    state.status = 'still'
  } else {
    state.status = 'detected'
  }

  return { status: state.status, event, speed }
}
