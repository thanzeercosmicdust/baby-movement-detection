import { useCallback, useRef, useState } from 'react'
import {
  createTrackerState,
  lockTrack,
  reacquireTrack,
  resetTrack,
  selectTrack,
  unlockTrack,
  updateTracks,
} from '../services/objectTracker.js'
import { peopleFromBoxes } from '../utils/trackingUtils.js'

function frameInstant(sample) {
  if (Number.isFinite(sample?.capturedAt)) return sample.capturedAt
  if (Number.isFinite(sample?.at) && sample.at < 1e11) return sample.at
  return null
}

function readSnapshot(state, sample, notice) {
  return {
    mode: state.mode,
    lockedId: state.lockedId,
    selectedId: state.selectedId,
    box: state.box,
    display: state.mode === 'idle' || state.mode === 'selected' ? state.people.map((box) => ({
      ...box,
      selected: String(box.id) === String(state.selectedId),
    })) : undefined,
    detectionConfidence: state.detectionConfidence,
    trackingConfidence: state.trackingConfidence,
    lastSeenAt: state.lastSeenAt,
    lostAt: state.lostAt,
    misses: state.misses,
    frameWidth: sample?.frameWidth || 0,
    frameHeight: sample?.frameHeight || 0,
    simulated: Boolean(sample?.simulated),
    notice,
  }
}

export function useBabyTracking() {
  const stateRef = useRef(createTrackerState())
  const signatureRef = useRef('')
  const noticeRef = useRef('')
  const sampleRef = useRef(null)
  const boxesRef = useRef([])
  const [snapshot, setSnapshot] = useState({
    mode: 'idle',
    lockedId: null,
    selectedId: null,
    box: null,
    display: [],
    detectionConfidence: null,
    trackingConfidence: 0,
    lastSeenAt: null,
    lostAt: null,
    misses: 0,
    frameWidth: 0,
    frameHeight: 0,
    simulated: false,
    notice: '',
    measured: false,
  })
  const [notice, setNotice] = useState('')

  const publish = useCallback((sample, result, force) => {
    if (sample?.frameWidth) sampleRef.current = sample
    const state = stateRef.current
    const display = result?.display || []
    boxesRef.current = display
    const source = sample?.frameWidth ? sample : sampleRef.current
    const signature = [
      state.mode,
      state.lockedId ?? '',
      state.selectedId ?? '',
      Math.round((state.detectionConfidence || 0) * 50),
      display
        .map((box) =>
          [
            box.id ?? '',
            box.lost ? 1 : 0,
            box.predicted ? 1 : 0,
            box.uncertain ? 1 : 0,
            box.candidate ? 1 : 0,
            box.selected ? 1 : 0,
          ].join(':'),
        )
        .join(','),
      source?.simulated ? 1 : 0,
      noticeRef.current,
      Math.floor((state.lastSeenAt || 0) / 1000),
    ].join('|')
    if (!force && signature === signatureRef.current) return
    signatureRef.current = signature
    setSnapshot({
      ...readSnapshot(state, source, noticeRef.current),
      display,
      measured: Boolean(result?.measured),
      mode: result?.mode || state.mode,
    })
  }, [])

  const setReason = useCallback((reason) => {
    noticeRef.current = reason || ''
    setNotice(noticeRef.current)
  }, [])

  const update = useCallback(
    (sample, settings) => {
      const people = peopleFromBoxes(sample?.people || (sample?.person ? [sample.person] : []), sample?.frameWidth, sample?.frameHeight)
      const result = updateTracks(stateRef.current, people, sample?.at || Date.now(), settings)
      const seenAt = frameInstant(sample)
      if (seenAt != null && result?.display) {
        for (const box of result.display) {
          if (box) box.capturedAt = seenAt
        }
      }
      publish(sample, result, false)
      return { ...result, box: stateRef.current.box, lockedId: stateRef.current.lockedId }
    },
    [publish],
  )

  const select = useCallback(
    (id) => {
      const result = selectTrack(stateRef.current, id)
      setReason(result.ok ? '' : result.reason)
      publish(null, { display: snapshotDisplay(stateRef.current), measured: false, mode: stateRef.current.mode }, true)
      return result
    },
    [publish, setReason],
  )

  const lock = useCallback(
    (settings) => {
      const result = lockTrack(stateRef.current, settings)
      setReason(result.ok ? '' : result.reason)
      publish(null, { display: snapshotDisplay(stateRef.current), measured: result.ok, mode: stateRef.current.mode }, true)
      return result
    },
    [publish, setReason],
  )

  const unlock = useCallback(() => {
    unlockTrack(stateRef.current)
    setReason('')
    publish(null, { display: snapshotDisplay(stateRef.current), measured: false, mode: stateRef.current.mode }, true)
  }, [publish, setReason])

  const reacquire = useCallback(
    (settings) => {
      const result = reacquireTrack(stateRef.current, settings)
      setReason(result.ok ? '' : result.reason)
      publish(null, { display: snapshotDisplay(stateRef.current), measured: result.ok, mode: stateRef.current.mode }, true)
      return result
    },
    [publish, setReason],
  )

  const reset = useCallback(() => {
    resetTrack(stateRef.current)
    setReason('')
    signatureRef.current = ''
    boxesRef.current = []
    setSnapshot(readSnapshot(stateRef.current, null, ''))
  }, [setReason])

  return { update, select, lock, unlock, reacquire, reset, snapshot, notice, boxesRef }
}

function snapshotDisplay(state) {
  if (state.lockedId == null) {
    return state.people.map((box) => ({
      ...box,
      selected: String(box.id) === String(state.selectedId),
    }))
  }
  return state.box ? [{ ...state.box, selected: true, lost: state.mode === 'lost', uncertain: state.mode === 'uncertain' }] : []
}
