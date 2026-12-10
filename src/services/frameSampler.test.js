import test from 'node:test'
import assert from 'node:assert/strict'
import { frameSampleSize } from './frameSampler.js'

test('inference frames keep aspect ratio and cap the long side at 640', () => {
  assert.deepEqual(frameSampleSize(1280, 720), { width: 640, height: 360 })
  assert.deepEqual(frameSampleSize(480, 640), { width: 480, height: 640 })
  assert.deepEqual(frameSampleSize(320, 240), { width: 320, height: 240 })
  assert.deepEqual(frameSampleSize(0, 720), { width: 0, height: 0 })
})
