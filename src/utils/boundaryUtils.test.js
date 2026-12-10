import test from 'node:test'
import assert from 'node:assert/strict'
import {
  BOUNDARY_ENTER_MESSAGE,
  BOUNDARY_LEAVE_MESSAGE,
  createBoundaryState,
  evaluateBoundaries,
  lineCrossingSide,
  pointInCircle,
  pointInPolygon,
  pointInRect,
  signedSide,
} from './boundaryUtils.js'

const settings = {
  mode: 'both',
  confirmFrames: 3,
  cooldownMs: 8000,
  lossGraceMs: 1500,
}

test('point in rectangle uses inclusive edges', () => {
  const rect = { x: 0.2, y: 0.2, width: 0.4, height: 0.3 }
  assert.equal(pointInRect({ x: 0.4, y: 0.3 }, rect), true)
  assert.equal(pointInRect({ x: 0.2, y: 0.2 }, rect), true)
  assert.equal(pointInRect({ x: 0.61, y: 0.3 }, rect), false)
})

test('point in circle corrects for frame aspect', () => {
  const aspect = 16 / 9
  const circle = { cx: 0.5, cy: 0.5, r: 0.1 }
  assert.equal(pointInCircle({ x: 0.5, y: 0.5 }, circle, aspect), true)
  assert.equal(pointInCircle({ x: 0.6, y: 0.5 }, circle, aspect), true)
  assert.equal(pointInCircle({ x: 0.62, y: 0.5 }, circle, aspect), false)
  assert.equal(pointInCircle({ x: 0.5, y: 0.5 + 0.1 * aspect }, circle, aspect), true)
  assert.equal(pointInCircle({ x: 0.5, y: 0.5 + 0.15 * aspect }, circle, aspect), false)
})

test('point in polygon uses ray casting', () => {
  const square = [
    { x: 0.2, y: 0.2 },
    { x: 0.8, y: 0.2 },
    { x: 0.8, y: 0.8 },
    { x: 0.2, y: 0.8 },
  ]
  assert.equal(pointInPolygon({ x: 0.5, y: 0.5 }, square), true)
  assert.equal(pointInPolygon({ x: 0.05, y: 0.05 }, square), false)
})

test('signed side is positive on the left of the line direction', () => {
  const a = { x: 0.5, y: 0.2 }
  const b = { x: 0.5, y: 0.8 }
  assert.equal(signedSide({ x: 0.4, y: 0.5 }, a, b), 1)
  assert.equal(signedSide({ x: 0.6, y: 0.5 }, a, b), -1)
})

test('line crossing requires the finite segment, not the infinite line', () => {
  const a = { x: 0.5, y: 0.2 }
  const b = { x: 0.5, y: 0.8 }
  assert.equal(lineCrossingSide({ x: 0.4, y: 0.5 }, { x: 0.6, y: 0.5 }, a, b), -1)
  assert.equal(lineCrossingSide({ x: 0.4, y: 0.05 }, { x: 0.6, y: 0.05 }, a, b), 0)
})

test('a single outside frame does not alert, three consistent frames do', () => {
  const state = createBoundaryState()
  const rect = [{ id: 'crib', type: 'rect', x: 0.2, y: 0.2, width: 0.4, height: 0.4 }]
  const inside = { x: 0.4, y: 0.4 }
  const outside = { x: 0.9, y: 0.9 }

  for (let i = 0; i < 3; i += 1) {
    const events = evaluateBoundaries(state, {
      point: inside,
      shapes: rect,
      aspect: 1,
      settings,
      now: i * 100,
    })
    assert.equal(events.length, 0)
  }
  assert.equal(state.confirmedInside, true)

  const flicker = evaluateBoundaries(state, {
    point: outside,
    shapes: rect,
    aspect: 1,
    settings,
    now: 400,
  })
  assert.equal(flicker.length, 0)
  assert.equal(state.confirmedInside, true)

  evaluateBoundaries(state, { point: inside, shapes: rect, aspect: 1, settings, now: 500 })
  evaluateBoundaries(state, { point: inside, shapes: rect, aspect: 1, settings, now: 600 })

  let leave = []
  for (let i = 0; i < 3; i += 1) {
    leave = evaluateBoundaries(state, {
      point: outside,
      shapes: rect,
      aspect: 1,
      settings,
      now: 1000 + i * 100,
    })
  }
  assert.equal(leave.some((event) => event.type === 'leave'), true)
})

test('missing detections do not count as leaving', () => {
  const state = createBoundaryState()
  const rect = [{ id: 'crib', type: 'rect', x: 0.2, y: 0.2, width: 0.4, height: 0.4 }]
  for (let i = 0; i < 3; i += 1) {
    evaluateBoundaries(state, {
      point: { x: 0.4, y: 0.4 },
      shapes: rect,
      aspect: 1,
      settings,
      now: i * 100,
    })
  }
  const missed = evaluateBoundaries(state, {
    point: null,
    shapes: rect,
    aspect: 1,
    settings,
    now: 500,
  })
  assert.deepEqual(missed, [])
  assert.equal(state.confirmedInside, true)
})

test('cooldown blocks a repeated leave until it expires', () => {
  const state = createBoundaryState()
  const rect = [{ id: 'crib', type: 'rect', x: 0.2, y: 0.2, width: 0.4, height: 0.4 }]
  const inside = { x: 0.4, y: 0.4 }
  const outside = { x: 0.9, y: 0.9 }
  const feed = (point, now) =>
    evaluateBoundaries(state, { point, shapes: rect, aspect: 1, settings, now })

  for (let i = 0; i < 3; i += 1) feed(inside, i)
  for (let i = 0; i < 3; i += 1) feed(outside, 10 + i)
  for (let i = 0; i < 3; i += 1) feed(inside, 20 + i)
  const suppressed = []
  for (let i = 0; i < 3; i += 1) suppressed.push(...feed(outside, 30 + i))
  assert.equal(suppressed.some((event) => event.type === 'leave'), false)

  for (let i = 0; i < 3; i += 1) feed(inside, 9000 + i)
  const allowed = []
  for (let i = 0; i < 3; i += 1) allowed.push(...feed(outside, 9100 + i))
  assert.equal(allowed.some((event) => event.type === 'leave'), true)
})

test('a line alerts only after the new side stays confirmed', () => {
  const state = createBoundaryState()
  const shapes = [
    {
      id: 'rail',
      type: 'line',
      points: [
        { x: 0.5, y: 0.2 },
        { x: 0.5, y: 0.8 },
      ],
    },
  ]
  const left = { x: 0.4, y: 0.5 }
  const right = { x: 0.6, y: 0.5 }
  for (let i = 0; i < 3; i += 1) {
    const events = evaluateBoundaries(state, {
      point: left,
      shapes,
      aspect: 1,
      settings,
      now: i * 100,
    })
    assert.equal(events.length, 0)
  }

  const first = evaluateBoundaries(state, {
    point: right,
    shapes,
    aspect: 1,
    settings,
    now: 400,
  })
  assert.equal(first.length, 0)

  let crossed = []
  for (let i = 0; i < 2; i += 1) {
    crossed = evaluateBoundaries(state, {
      point: { x: 0.62, y: 0.5 },
      shapes,
      aspect: 1,
      settings,
      now: 500 + i * 100,
    })
  }
  assert.equal(crossed.some((event) => event.type === 'line_cross'), true)
  assert.equal(crossed.find((event) => event.type === 'line_cross').message, BOUNDARY_LEAVE_MESSAGE)
})

test('a near-edge step stays inside, and a clear exit is a critical leave', () => {
  const state = createBoundaryState()
  const shapes = [{ id: 'crib', type: 'rect', name: 'Crib', x: 0.2, y: 0.2, width: 0.4, height: 0.4 }]
  const edged = { ...settings, confirmFrames: 1, hysteresis: 0.03 }
  evaluateBoundaries(state, { point: { x: 0.4, y: 0.4 }, shapes, aspect: 1, settings: edged, now: 0 })
  assert.equal(state.confirmedInside, true)

  const held = evaluateBoundaries(state, {
    point: { x: 0.61, y: 0.4 },
    shapes,
    aspect: 1,
    settings: edged,
    now: 10,
  })
  assert.equal(held.length, 0)
  assert.equal(state.confirmedInside, true)

  const left = evaluateBoundaries(state, {
    point: { x: 0.9, y: 0.4 },
    shapes,
    aspect: 1,
    settings: edged,
    now: 20,
  })
  assert.equal(left.length, 1)
  assert.equal(left[0].type, 'leave')
  assert.equal(left[0].priority, 'critical')
  assert.equal(left[0].message, BOUNDARY_LEAVE_MESSAGE)
  assert.equal(left[0].boundaryName, 'Crib')
})

test('a path that cuts through a boundary between samples alerts enter and leave once', () => {
  const state = createBoundaryState()
  const shapes = [{ id: 'gate', type: 'rect', name: 'Gate', x: 0.4, y: 0.2, width: 0.15, height: 0.6 }]
  evaluateBoundaries(state, { point: { x: 0.1, y: 0.5 }, shapes, aspect: 1, settings, now: 0 })
  const crossed = evaluateBoundaries(state, { point: { x: 0.9, y: 0.5 }, shapes, aspect: 1, settings, now: 100 })
  assert.equal(crossed.filter((event) => event.message === BOUNDARY_ENTER_MESSAGE).length, 1)
  assert.equal(crossed.filter((event) => event.message === BOUNDARY_LEAVE_MESSAGE).length, 1)
  assert.equal(crossed[0].boundaryName, 'Gate')

  const again = evaluateBoundaries(state, { point: { x: 0.1, y: 0.5 }, shapes, aspect: 1, settings, now: 200 })
  assert.equal(again.length, 0)
})
