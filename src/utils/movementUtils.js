/**
 * Movement of a tracked box. One jittery step is smoothed before it can count as a wake.
 * `possible_wake` means significant movement lasted long enough. It does not mean the baby is awake.
 */
import { evaluateMovement } from './detectionUtils.js'

export function evaluateTrackedMovement(state, point, now, settings = {}) {
  if (settings.hold) {
    return { status: state.status || 'no_baby', event: null, speed: state.lastSpeed || 0, held: true }
  }

  const result = evaluateMovement(state, point, now, { ...settings, smooth: settings.smooth !== false })

  if (result.event?.type === 'detection_lost') {
    result.event = { ...result.event, priority: 'high' }
    state.moveNotified = false
    return result
  }

  if (result.event?.type === 'movement') {
    result.event = {
      ...result.event,
      priority: 'high',
      level: 'warning',
    }
    return result
  }

  if (result.status === 'moving' && !state.moveNotified) {
    state.moveNotified = true
    result.event = {
      type: 'movement',
      level: 'info',
      priority: 'normal',
      message: 'Movement detected.',
    }
    return result
  }

  if (result.status === 'still' || result.status === 'detected' || result.status === 'no_baby') {
    state.moveNotified = false
  }
  return result
}
