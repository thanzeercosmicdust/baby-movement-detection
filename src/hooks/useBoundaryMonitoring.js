import { useCallback, useRef, useState } from 'react'
import { createBoundaryState, evaluateBoundaries, noteBoundaryGap } from '../utils/boundaryUtils.js'
import { boxCenterNormalized } from '../utils/detectionUtils.js'

export function useBoundaryMonitoring() {
  const stateRef = useRef(createBoundaryState())
  const [inside, setInside] = useState(null)

  const evaluate = useCallback((sample, shapes, settings) => {
    const point = sample?.useTrack
      ? sample.trackPoint || null
      : sample?.person
        ? boxCenterNormalized(sample.person, sample.frameWidth, sample.frameHeight)
        : null
    const aspect = sample?.frameWidth && sample?.frameHeight ? sample.frameWidth / sample.frameHeight : 1
    const events = evaluateBoundaries(stateRef.current, {
      point,
      shapes,
      aspect,
      settings,
      now: sample?.at || performance.now(),
    })
    const nextInside = stateRef.current.confirmedInside
    setInside((current) => (current === nextInside ? current : nextInside))
    return { point, events, inside: nextInside }
  }, [])

  const reset = useCallback(() => {
    stateRef.current = createBoundaryState()
    setInside(null)
  }, [])

  const noteGap = useCallback(() => {
    noteBoundaryGap(stateRef.current)
  }, [])

  return { evaluate, reset, noteGap, inside }
}
