import { useCallback, useEffect, useRef, useState } from 'react'
import { DEMO_FRAME, drawDemoFrame } from '../utils/demoScene.js'

function cameraErrorMessage(error) {
  if (error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError') {
    return 'Camera permission was denied. Allow camera access in the browser and try again.'
  }
  if (error?.name === 'NotFoundError' || error?.name === 'DevicesNotFoundError') {
    return 'No camera was found on this device.'
  }
  if (error?.name === 'NotReadableError' || error?.name === 'TrackStartError') {
    return 'The camera is already in use by another application.'
  }
  if (error?.name === 'OverconstrainedError') {
    return 'The selected camera could not be started. Try the default camera.'
  }
  return error?.message || 'Unable to start the camera.'
}

export function useCamera(onDemoSampleRef) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const demoRef = useRef(null)
  const wakeUntilRef = useRef(0)
  const hideUntilRef = useRef(0)
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')
  const [devices, setDevices] = useState([])
  const [deviceId, setDeviceId] = useState('')
  const [videoSize, setVideoSize] = useState({ width: 0, height: 0 })
  const [disconnectTick, setDisconnectTick] = useState(0)

  const stopStream = useCallback(() => {
    const demo = demoRef.current
    if (demo) {
      cancelAnimationFrame(demo.raf)
      demoRef.current = null
    }
    const stream = streamRef.current
    if (stream) {
      for (const track of stream.getTracks()) track.stop()
      streamRef.current = null
    }
    const video = videoRef.current
    if (video) video.srcObject = null
  }, [])

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return
    try {
      const all = await navigator.mediaDevices.enumerateDevices()
      const videos = all.filter((device) => device.kind === 'videoinput')
      setDevices(videos)
      setDeviceId((current) => current || videos.find((device) => device.deviceId)?.deviceId || '')
    } catch {
      setDevices([])
    }
  }, [])

  const updateSize = useCallback(() => {
    const video = videoRef.current
    if (!video?.videoWidth || !video.videoHeight) return
    setVideoSize({ width: video.videoWidth, height: video.videoHeight })
  }, [])

  const start = useCallback(
    async (nextDeviceId) => {
      setError('')
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('error')
        setError('This browser cannot open a camera. Use the simulated demo, or open the app on localhost in Chrome or Edge.')
        return
      }
      setStatus('starting')
      stopStream()
      const chosen = nextDeviceId === undefined ? deviceId : nextDeviceId
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            deviceId: chosen ? { exact: chosen } : undefined,
            width: { ideal: 960 },
            height: { ideal: 540 },
          },
        })
        streamRef.current = stream
        const video = videoRef.current
        if (!video) {
          for (const track of stream.getTracks()) track.stop()
          streamRef.current = null
          return
        }
        video.srcObject = stream
        await video.play()
        updateSize()
        setStatus('live')
        const track = stream.getVideoTracks()[0]
        if (track) {
          track.onended = () => {
            setStatus('error')
            setError('Camera disconnected.')
            setVideoSize({ width: 0, height: 0 })
            setDisconnectTick((value) => value + 1)
          }
        }
        await refreshDevices()
      } catch (err) {
        setStatus('error')
        setVideoSize({ width: 0, height: 0 })
        setError(cameraErrorMessage(err))
      }
    },
    [deviceId, refreshDevices, stopStream, updateSize],
  )

  const startDemo = useCallback(() => {
    setError('')
    stopStream()
    const canvas = document.createElement('canvas')
    canvas.width = DEMO_FRAME.width
    canvas.height = DEMO_FRAME.height
    const context = canvas.getContext('2d')
    const startedAt = performance.now()
    const stream = canvas.captureStream(30)
    streamRef.current = stream
    const video = videoRef.current
    if (video) {
      video.srcObject = stream
      video.play().catch(() => {})
    }
    setVideoSize({ width: DEMO_FRAME.width, height: DEMO_FRAME.height })
    setStatus('demo')

    const session = { raf: 0, latest: null, lastSample: 0 }
    const frame = (now) => {
      session.latest = drawDemoFrame(context, now - startedAt, {
        wake: now < wakeUntilRef.current,
        hidden: now < hideUntilRef.current,
      })
      if (now - session.lastSample >= 50) {
        session.lastSample = now
        onDemoSampleRef.current?.(session.latest)
      }
      session.raf = requestAnimationFrame(frame)
    }
    session.raf = requestAnimationFrame(frame)
    demoRef.current = session
  }, [onDemoSampleRef, stopStream])

  const stop = useCallback(() => {
    stopStream()
    setStatus('idle')
    setError('')
    setVideoSize({ width: 0, height: 0 })
  }, [stopStream])

  const triggerDemoWake = useCallback(() => {
    wakeUntilRef.current = performance.now() + 2200
  }, [])

  const triggerDemoLoss = useCallback(() => {
    hideUntilRef.current = performance.now() + 2200
  }, [])

  useEffect(() => {
    let cancelled = false
    async function loadDevices() {
      if (!navigator.mediaDevices?.enumerateDevices) return
      try {
        const all = await navigator.mediaDevices.enumerateDevices()
        if (cancelled) return
        const videos = all.filter((device) => device.kind === 'videoinput')
        setDevices(videos)
        setDeviceId((current) => current || videos.find((device) => device.deviceId)?.deviceId || '')
      } catch {
        if (!cancelled) setDevices([])
      }
    }
    loadDevices()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return undefined
    const onMeta = () => updateSize()
    video.addEventListener('loadedmetadata', onMeta)
    video.addEventListener('resize', onMeta)
    return () => {
      video.removeEventListener('loadedmetadata', onMeta)
      video.removeEventListener('resize', onMeta)
    }
  }, [updateSize])

  useEffect(() => () => stopStream(), [stopStream])

  return {
    videoRef,
    status,
    error,
    devices,
    deviceId,
    setDeviceId,
    videoSize,
    disconnectTick,
    start,
    stop,
    startDemo,
    triggerDemoWake,
    triggerDemoLoss,
  }
}
