import test from 'node:test'
import assert from 'node:assert/strict'
import {
  boxCenterNormalized,
  createMovementState,
  evaluateMovement,
  getVideoContentRect,
  selectPerson,
} from './detectionUtils.js'

const settings = {
  sensitivity: 'medium',
  stillDurationMs: 1500,
  wakeDurationMs: 800,
  lossGraceMs: 1500,
  cooldownMs: 8000,
  alertOnDetectionLoss: true,
  aspect: 1,
}

test('content rect letterboxes and pillarboxes without stretching', () => {
  const wide = getVideoContentRect(1000, 500, 1000, 1000)
  assert.equal(wide.width, 500)
  assert.equal(wide.height, 500)
  assert.equal(wide.x, 250)
  assert.equal(wide.y, 0)

  const tall = getVideoContentRect(1000, 1000, 1600, 900)
  assert.ok(Math.abs(tall.width - 1000) < 0.001)
  assert.ok(Math.abs(tall.height - 562.5) < 0.001)
  assert.equal(tall.x, 0)
})

test('the largest person box is the tracking target', () => {
  const chosen = selectPerson({
    boxes: [
      { name: 'person', cls: 0, conf: 0.9, x1: 0, y1: 0, x2: 10, y2: 10 },
      { name: 'person', cls: 0, conf: 0.4, x1: 0, y1: 0, x2: 40, y2: 40 },
      { name: 'cat', cls: 15, conf: 0.99, x1: 0, y1: 0, x2: 80, y2: 80 },
    ],
  })
  assert.equal(chosen.count, 2)
  assert.equal(chosen.person.x2, 40)
})

test('box center is normalized by the frame size', () => {
  const center = boxCenterNormalized({ x1: 10, y1: 20, x2: 30, y2: 60 }, 100, 200)
  assert.equal(center.x, 0.2)
  assert.equal(center.y, 0.2)
})

test('still, moving, and possible wake use speed and duration', () => {
  const state = createMovementState()
  const stillPoint = { x: 0.5, y: 0.5 }
  let result = evaluateMovement(state, stillPoint, 0, settings)
  assert.equal(result.status, 'detected')

  result = evaluateMovement(state, { x: 0.501, y: 0.5 }, 1600, settings)
  assert.equal(result.status, 'still')

  result = evaluateMovement(state, { x: 0.521, y: 0.5 }, 1700, settings)
  assert.equal(result.status, 'detected')
  result = evaluateMovement(state, { x: 0.571, y: 0.5 }, 2100, settings)
  assert.equal(result.status, 'moving')
  assert.equal(result.event, null)

  let wake = null
  let wakeEvent = null
  let x = 0.571
  for (let t = 2200; t <= 3200; t += 100) {
    x += 0.04
    wake = evaluateMovement(state, { x, y: 0.5 }, t, settings)
    if (wake.event) wakeEvent = wake.event
  }
  assert.equal(wake.status, 'possible_wake')
  assert.equal(wakeEvent?.type, 'movement')

  const repeat = evaluateMovement(state, { x: x + 0.04, y: 0.5 }, 3300, settings)
  assert.equal(repeat.event, null)
})

test('a short detection gap is ignored and a long gap alerts once', () => {
  const state = createMovementState()
  evaluateMovement(state, { x: 0.5, y: 0.5 }, 0, settings)
  evaluateMovement(state, { x: 0.5, y: 0.5 }, 1600, settings)
  const brief = evaluateMovement(state, null, 2000, settings)
  assert.equal(brief.status, 'still')
  assert.equal(brief.event, null)

  const lost = evaluateMovement(state, null, 4000, settings)
  assert.equal(lost.status, 'no_baby')
  assert.equal(lost.event?.type, 'detection_lost')

  const again = evaluateMovement(state, null, 4200, settings)
  assert.equal(again.event, null)
})
