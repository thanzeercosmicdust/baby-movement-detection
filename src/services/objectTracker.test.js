import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createTrackerState,
  lockTrack,
  reacquireTrack,
  selectTrack,
  resetTrack,
  unlockTrack,
  updateTracks,
} from './objectTracker.js'

function person(id, x, conf = 0.94) {
  return { id, conf, name: 'person', x1: x, y1: 0.3, x2: x + 0.12, y2: 0.7 }
}

const options = { coastFrames: 3, trackingMin: 0.35 }

test('locking keeps the selected id when another person is closer', () => {
  const state = createTrackerState()
  updateTracks(state, [person(1, 0.2), person(2, 0.6)], 0, options)
  assert.equal(selectTrack(state, 1).ok, true)
  assert.equal(lockTrack(state, options).ok, true)

  const result = updateTracks(state, [person(2, 0.2), person(1, 0.55)], 100, options)
  assert.equal(result.mode, 'locked')
  assert.equal(result.display.length, 1)
  assert.equal(result.display[0].id, 1)
  assert.equal(state.lockedId, 1)
  assert.equal(selectTrack(state, 2).ok, false)
})

test('a moving target keeps the same id', () => {
  const state = createTrackerState()
  updateTracks(state, [person(7, 0.1)], 0, options)
  selectTrack(state, 7)
  lockTrack(state, options)
  for (const x of [0.25, 0.48, 0.7]) {
    const result = updateTracks(state, [person(7, x), person(8, 0.05)], x * 1000, options)
    assert.equal(result.mode, 'locked')
    assert.equal(result.display[0].id, 7)
    assert.equal(result.measured, true)
  }
})

test('occlusion coasts on the same id and does not adopt a different person', () => {
  const state = createTrackerState()
  updateTracks(state, [person(1, 0.4)], 0, options)
  selectTrack(state, 1)
  lockTrack(state, options)

  const missing = updateTracks(state, [person(2, 0.42)], 100, options)
  assert.equal(missing.mode, 'uncertain')
  assert.equal(missing.display.some((box) => box.id === 2), false)
  assert.equal(state.lockedId, 1)
  assert.equal(missing.measured, false)

  const back = updateTracks(state, [person(1, 0.46), person(2, 0.1)], 200, options)
  assert.equal(back.mode, 'locked')
  assert.equal(back.display.length, 1)
  assert.equal(back.display[0].id, 1)
})

test('a long gap is tracking lost and a different id still requires a new lock', () => {
  const state = createTrackerState()
  updateTracks(state, [person(1, 0.4, 0.9)], 0, options)
  selectTrack(state, 1)
  lockTrack(state, options)

  let lost = null
  for (let frame = 1; frame <= 4; frame += 1) {
    lost = updateTracks(state, [person(2, 0.4)], frame * 100, options)
  }
  assert.equal(lost.mode, 'lost')
  const trackingLost = lost.events.find((event) => event.type === 'tracking_lost')
  assert.match(trackingLost.message, /^BABY TRACKING LOST at /)
  assert.ok(trackingLost.lostAt > 1e11)
  assert.ok(trackingLost.lastSeenAt > 1e11)
  assert.equal(state.lockedId, 1)
  assert.equal(reacquireTrack(state, options).ok, false)

  const repeated = updateTracks(state, [person(2, 0.4)], 900, options)
  assert.equal(repeated.events.length, 0)
  assert.equal(selectTrack(state, 2).ok, true)
  assert.equal(lockTrack(state, options).ok, true)
  assert.equal(state.lockedId, 2)
  assert.equal(state.mode, 'locked')
})

test('confidence below the threshold is uncertain and is not a measured lock', () => {
  const state = createTrackerState()
  updateTracks(state, [person(1, 0.3, 0.9)], 0, options)
  selectTrack(state, 1)
  lockTrack(state, options)
  const low = updateTracks(state, [person(1, 0.32, 0.1)], 100, options)
  assert.equal(low.mode, 'uncertain')
  assert.equal(low.measured, false)
  assert.notEqual(low.mode, 'locked')
})

test('unlock and reset clear the lock', () => {
  const state = createTrackerState()
  updateTracks(state, [person(1, 0.3), person(4, 0.7)], 0, options)
  selectTrack(state, 1)
  lockTrack(state, options)
  unlockTrack(state)
  assert.equal(state.lockedId, null)
  const shown = updateTracks(state, [person(1, 0.3), person(4, 0.7)], 50, options)
  assert.equal(shown.display.length, 2)
  resetTrack(state)
  assert.equal(state.mode, 'idle')
  assert.equal(state.lockedId, null)
})
