import { useCallback, useRef, useState } from 'react'
import { boxCenterNormalized, createMovementState, noteMovementGap } from '../utils/detectionUtils.js'
import { evaluateTrackedMovement } from '../utils/movementUtils.js'

export function useMovementDetection() {
  const stateRef = useRef(createMovementState())
  const [snapshot, setSnapshot] = useState({ status: 'no_baby', speed: 0 })

  const publish = useCallback((status, speed) => {
    const rounded = Math.round(speed * 100) / 100
    setSnapshot((current) => {
      if (current.status === status && current.speed === rounded) return current
      return { status, speed: rounded }
    })
  }, [])

  const evaluate = useCallback(
    (sample, settings) => {
      const point = sample?.useTrack
        ? sample.trackPoint || null
        : sample?.person
          ? boxCenterNormalized(sample.person, sample.frameWidth, sample.frameHeight)
          : null
      const aspect = sample?.frameWidth && sample?.frameHeight ? sample.frameWidth / sample.frameHeight : 1
      const result = evaluateTrackedMovement(stateRef.current, point, sample?.at || performance.now(), {
        ...settings,
        aspect,
        hold: Boolean(sample?.hold),
        suppressLoss: Boolean(sample?.suppressLoss),
      })
      publish(result.status, result.speed || 0)
      return result
    },
    [publish],
  )

  const reset = useCallback(() => {
    stateRef.current = createMovementState()
    setSnapshot({ status: 'no_baby', speed: 0 })
  }, [])

  const noteGap = useCallback(() => {
    noteMovementGap(stateRef.current)
  }, [])

  return { evaluate, reset, noteGap, snapshot }
}
