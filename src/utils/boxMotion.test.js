import test from 'node:test'
import assert from 'node:assert/strict'
import { advanceBoxMotion, approachBox, createBoxMotion, hitDetectionBox, leadTarget, predictBox } from './boxMotion.js'

test('approachBox eases toward the target and snaps across a large jump', () => {
  const start = { x1: 0.1, y1: 0.2, x2: 0.3, y2: 0.5 }
  const near = { x1: 0.14, y1: 0.22, x2: 0.34, y2: 0.52 }
  const step = approachBox(start, near, 36)
  assert.ok(step.x1 > start.x1 && step.x1 < near.x1)

  const far = approachBox(start, { x1: 0.7, y1: 0.7, x2: 0.9, y2: 0.95 }, 16)
  assert.equal(far.x1, 0.7)
  assert.equal(approachBox(null, near, 16).x1, near.x1)
})

test('leadTarget follows the last step and stays inside the frame', () => {
  const next = leadTarget({ x1: 0.1, y1: 0.2, x2: 0.3, y2: 0.5 }, { x1: 0.2, y1: 0.2, x2: 0.4, y2: 0.5 })
  assert.ok(next.x1 > 0.2)
  assert.ok(next.x1 - 0.2 < 0.051)

  const edge = leadTarget({ x1: 0.9, y1: 0.1, x2: 1, y2: 0.4 }, { x1: 1.1, y1: 0.1, x2: 1.3, y2: 0.4 })
  assert.ok(edge.x2 <= 1.2)
})

test('predictBox carries a fast box forward and stops at the cap', () => {
  const raw = { x1: 0.2, y1: 0.2, x2: 0.4, y2: 0.6 }
  const velocity = { x1: 0.001, y1: 0, x2: 0.001, y2: 0 }
  const ahead = predictBox(raw, velocity, 80)
  assert.ok(Math.abs(ahead.x1 - 0.28) < 0.0001)
  assert.equal(predictBox(raw, velocity, 5000).x1, predictBox(raw, velocity, 240).x1)
})

test('advanceBoxMotion keeps sliding between detections', () => {
  const motion = createBoxMotion()
  const first = { id: 1, conf: 0.9, x1: 0.1, y1: 0.2, x2: 0.3, y2: 0.6, capturedAt: 1000 }
  advanceBoxMotion(motion, [first], 16, 1000)
  const second = { id: 1, conf: 0.9, x1: 0.2, y1: 0.2, x2: 0.4, y2: 0.6, capturedAt: 1100 }
  const atDetection = advanceBoxMotion(motion, [second], 16, 1180)
  const coast = advanceBoxMotion(motion, [second], 16, 1260)
  assert.ok(atDetection[0].x1 > 0.24)
  assert.ok(coast[0].x1 > atDetection[0].x1)
})

test('advanceBoxMotion keeps identity while the rectangle moves', () => {
  const motion = createBoxMotion()
  const first = advanceBoxMotion(motion, [{ id: 4, conf: 0.8, x1: 0.1, y1: 0.1, x2: 0.2, y2: 0.3 }], 32)
  const second = advanceBoxMotion(motion, [{ id: 4, conf: 0.81, x1: 0.16, y1: 0.12, x2: 0.26, y2: 0.32 }], 32)
  assert.equal(first[0].id, 4)
  assert.equal(second[0].id, 4)
  assert.ok(second[0].x1 > first[0].x1)
  assert.equal(advanceBoxMotion(motion, [], 16).length, 0)
})

test('hitDetectionBox selects a free person and ignores a locked box', () => {
  const rect = { x: 0, y: 0, width: 100, height: 100 }
  const boxes = [{ id: 3, x1: 0.1, y1: 0.1, x2: 0.4, y2: 0.5 }]
  assert.equal(hitDetectionBox(boxes, { x: 20, y: 20 }, rect, 'idle')?.id, 3)
  assert.equal(hitDetectionBox(boxes, { x: 20, y: 20 }, rect, 'locked'), null)
  assert.equal(hitDetectionBox(boxes, { x: 80, y: 80 }, rect, 'idle'), null)
})
