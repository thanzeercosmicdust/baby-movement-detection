import test from 'node:test'
import assert from 'node:assert/strict'
import { cameraDisconnectEvent, trackingLostMessage } from './alertUtils.js'
import { referencePoint } from './trackingUtils.js'

test('camera disconnect is an immediate high alert and not a boundary critical', () => {
  const event = cameraDisconnectEvent()
  assert.equal(event.priority, 'high')
  assert.equal(event.message, 'Camera disconnected.')
  assert.notEqual(event.priority, 'critical')
})

test('a tracking-lost alert names the loss time and an earlier last sighting', () => {
  const lostAt = new Date(2026, 11, 10, 15, 21, 42).getTime()
  const seenAt = new Date(2026, 11, 10, 15, 21, 36).getTime()
  const message = trackingLostMessage(lostAt, seenAt)
  assert.match(message, /^BABY TRACKING LOST at /)
  assert.match(message, /Last seen at /)
  assert.equal(trackingLostMessage(lostAt, lostAt).includes('Last seen'), false)
})

test('the tracking point is the box center or the bottom center', () => {
  const box = { x1: 0.2, y1: 0.2, x2: 0.4, y2: 0.6 }
  const center = referencePoint(box, 'center')
  const bottom = referencePoint(box, 'bottom')
  assert.ok(Math.abs(center.x - 0.3) < 1e-9)
  assert.ok(Math.abs(center.y - 0.4) < 1e-9)
  assert.ok(Math.abs(bottom.x - 0.3) < 1e-9)
  assert.equal(bottom.y, 0.6)
})
