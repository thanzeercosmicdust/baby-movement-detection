import test from 'node:test'
import assert from 'node:assert/strict'
import { createMovementState } from './detectionUtils.js'
import { evaluateTrackedMovement } from './movementUtils.js'

const settings = {
  sensitivity: 'medium',
  stillDurationMs: 1500,
  wakeDurationMs: 800,
  lossGraceMs: 1500,
  cooldownMs: 8000,
  alertOnDetectionLoss: true,
  aspect: 1,
  smooth: false,
}

test('movement starts as a normal alert and does not repeat every frame', () => {
  const state = createMovementState()
  evaluateTrackedMovement(state, { x: 0.5, y: 0.5 }, 0, settings)
  evaluateTrackedMovement(state, { x: 0.501, y: 0.5 }, 1600, settings)
  const started = evaluateTrackedMovement(state, { x: 0.521, y: 0.5 }, 1700, settings)
  const moving = evaluateTrackedMovement(state, { x: 0.571, y: 0.5 }, 2100, settings)
  assert.equal(moving.status, 'moving')
  const first = started.event?.priority === 'normal' ? started.event : moving.event
  assert.equal(first.priority, 'normal')
  assert.equal(first.message, 'Movement detected.')
  const again = evaluateTrackedMovement(state, { x: 0.62, y: 0.5 }, 2500, settings)
  assert.equal(again.event, null)
})

test('one fast frame is not a wake, and sustained movement is a high alert once', () => {
  const state = createMovementState()
  evaluateTrackedMovement(state, { x: 0.2, y: 0.5 }, 0, settings)
  const spike = evaluateTrackedMovement(state, { x: 0.45, y: 0.5 }, 100, settings)
  assert.notEqual(spike.status, 'possible_wake')
  assert.notEqual(spike.event?.priority, 'high')

  let wake = null
  let x = 0.45
  for (let time = 200; time <= 1200; time += 100) {
    x += 0.04
    const step = evaluateTrackedMovement(state, { x, y: 0.5 }, time, settings)
    if (step.event?.priority === 'high') wake = step.event
  }
  assert.equal(wake.priority, 'high')
  assert.equal(wake.type, 'movement')
  const repeat = evaluateTrackedMovement(state, { x: x + 0.04, y: 0.5 }, 1300, settings)
  assert.equal(repeat.event, null)
})

test('held samples do not invent movement while tracking is uncertain', () => {
  const state = createMovementState()
  evaluateTrackedMovement(state, { x: 0.4, y: 0.4 }, 0, settings)
  const held = evaluateTrackedMovement(state, null, 500, { ...settings, hold: true })
  assert.equal(held.event, null)
  assert.equal(held.held, true)
})
