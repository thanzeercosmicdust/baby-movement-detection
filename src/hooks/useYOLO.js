import { useCallback, useEffect, useRef, useState } from 'react'
import { sampleVideoFrame } from '../services/frameSampler.js'
import { listPeople, resetYoloTracker, TRACKER_CONFIG } from '../services/trackingService.js'
import { DEFAULT_MODEL_URL, freeYoloModel, loadYoloModel, trackFrame } from '../services/yoloService.js'
import { findPersonClassId } from '../utils/detectionUtils.js'

function inferenceInterval(fps) {
  const target = Math.min(20, Math.max(8, Number(fps) || 12))
  return 1000 / target
}

export function useYOLO({ enabled, videoRef, fps, confidence, onResultRef }) {
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  const [info, setInfo] = useState(null)
  const settingsRef = useRef({ fps, confidence })
  const personClassRef = useRef(0)

  useEffect(() => {
    settingsRef.current = { fps, confidence }
  }, [confidence, fps])

  const applyLoaded = useCallback(async (source) => {
    try {
      const next = await loadYoloModel(source)
      personClassRef.current = findPersonClassId(next.names)
      setInfo({ ...next, personClassId: personClassRef.current })
      setError('')
      setStatus('ready')
    } catch (err) {
      if (err?.code === 'cancelled') return
      setInfo(null)
      setStatus('error')
      setError(err?.message || 'Failed to load the YOLO model.')
    }
  }, [])

  useEffect(() => {
    applyLoaded(DEFAULT_MODEL_URL)
    return () => freeYoloModel()
  }, [applyLoaded])

  const reload = useCallback(
    (source) => {
      setStatus('loading')
      setError('')
      return applyLoaded(source)
    },
    [applyLoaded],
  )

  useEffect(() => {
    if (!enabled || status !== 'ready') return undefined
    let raf = 0
    let stopped = false
    let busy = false
    let lastRun = 0
    let failures = 0

    const tick = (now) => {
      raf = requestAnimationFrame(tick)
      if (stopped || document.hidden || busy) return
      if (now - lastRun < inferenceInterval(settingsRef.current.fps)) return
      const video = videoRef.current
      if (!video || video.readyState < 2 || !video.videoWidth) return
      const capturedAt = performance.now()
      const frame = sampleVideoFrame(video)
      if (!frame) return
      lastRun = now
      busy = true
      const classId = personClassRef.current
      trackFrame(frame, {
        tracker: TRACKER_CONFIG,
        conf: Number(settingsRef.current.confidence) || 0.35,
        iou: 0.5,
        classes: Number.isFinite(classId) ? [classId] : undefined,
      })
        .then((results) => {
          if (stopped) return
          failures = 0
          const people = listPeople(results)
          onResultRef.current?.({
            simulated: false,
            people,
            person: null,
            personCount: people.length,
            frameWidth: results.width > 0 ? results.width : frame.width,
            frameHeight: results.height > 0 ? results.height : frame.height,
            capturedAt,
            at: performance.now(),
          })
        })
        .catch((err) => {
          if (stopped) return
          failures += 1
          if (failures >= 2) {
            setError(err?.message || 'Inference failed.')
          }
        })
        .finally(() => {
          busy = false
        })
    }

    raf = requestAnimationFrame(tick)
    return () => {
      stopped = true
      cancelAnimationFrame(raf)
    }
  }, [enabled, onResultRef, status, videoRef])

  const resetTracker = useCallback(() => {
    resetYoloTracker()
  }, [])

  return { status, error, info, reload, resetTracker }
}
