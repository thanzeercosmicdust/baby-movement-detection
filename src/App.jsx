import { useCallback, useEffect, useRef, useState } from 'react'
import AlertManager from './components/AlertManager.jsx'
import CameraFeed from './components/CameraFeed.jsx'
import CriticalAlertBanner from './components/CriticalAlertBanner.jsx'
import DrawingToolbar from './components/DrawingToolbar.jsx'
import EventHistory from './components/EventHistory.jsx'
import MonitoringCanvas from './components/MonitoringCanvas.jsx'
import SettingsPanel from './components/SettingsPanel.jsx'
import StatusPanel from './components/StatusPanel.jsx'
import TrackingStatus from './components/TrackingStatus.jsx'
import { useBabyTracking } from './hooks/useBabyTracking.js'
import { useBoundaryMonitoring } from './hooks/useBoundaryMonitoring.js'
import { useCamera } from './hooks/useCamera.js'
import { useMovementDetection } from './hooks/useMovementDetection.js'
import { useYOLO } from './hooks/useYOLO.js'
import { cameraDisconnectEvent, createEvent, notificationSupport, requestNotificationPermission, stopAlarm } from './utils/alertUtils.js'
import { DEMO_CRIB } from './utils/demoScene.js'
import { BOUNDARY_COLORS, DEFAULT_SETTINGS, MOVEMENT_LABELS } from './utils/detectionUtils.js'
import { referencePoint } from './utils/trackingUtils.js'

const SHAPES_KEY = 'baby-monitor-shapes'
const SETTINGS_KEY = 'baby-monitor-settings'

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw)
  } catch {
    return fallback
  }
}

function isStoredShape(shape) {
  if (!shape || typeof shape.id !== 'string') return false
  if (shape.type === 'rect') return Number.isFinite(shape.x) && Number.isFinite(shape.width) && shape.width > 0
  if (shape.type === 'circle') return Number.isFinite(shape.cx) && Number.isFinite(shape.r) && shape.r > 0
  if (shape.type === 'line') return Array.isArray(shape.points) && shape.points.length >= 2
  if (shape.type === 'polygon') return Array.isArray(shape.points) && shape.points.length >= 3
  return false
}

function loadShapes() {
  const saved = loadJson(SHAPES_KEY, [])
  if (!Array.isArray(saved)) return []
  return saved.filter(isStoredShape)
}

function loadSettings() {
  const saved = loadJson(SETTINGS_KEY, {})
  const merged = { ...DEFAULT_SETTINGS, ...(saved && typeof saved === 'object' ? saved : {}) }
  if (merged.notificationsEnabled && notificationSupport() !== 'granted') {
    merged.notificationsEnabled = false
  }
  merged.inferenceFps = Math.min(20, Math.max(8, Number(merged.inferenceFps) || DEFAULT_SETTINGS.inferenceFps))
  return merged
}

export default function App() {
  const [settings, setSettings] = useState(loadSettings)
  const [shapes, setShapes] = useState(loadShapes)
  const [tool, setTool] = useState('select')
  const [color, setColor] = useState(BOUNDARY_COLORS[0])
  const [selectedId, setSelectedId] = useState(null)
  const [monitoring, setMonitoring] = useState(false)
  const [history, setHistory] = useState([])
  const [alerts, setAlerts] = useState([])
  const [fps, setFps] = useState(0)
  const [critical, setCritical] = useState(null)
  const [cameraWarning, setCameraWarning] = useState(false)
  const [notificationNote, setNotificationNote] = useState('')
  const [permission, setPermission] = useState(() => notificationSupport())

  const shapesRef = useRef(shapes)
  const settingsRef = useRef(settings)
  const armedRef = useRef(monitoring)
  const interactingRef = useRef(false)
  const sampleRef = useRef(() => {})
  const statusRef = useRef('no_baby')
  const fpsRef = useRef({ frames: 0, stamp: 0 })
  const cameraAlertRef = useRef(0)

  const boundary = useBoundaryMonitoring()
  const movement = useMovementDetection()
  const tracking = useBabyTracking()
  const resetBoundary = boundary.reset
  const resetMovement = movement.reset
  const noteBoundaryGap = boundary.noteGap
  const noteMovementGap = movement.noteGap
  const evaluateBoundary = boundary.evaluate
  const evaluateMovement = movement.evaluate

  const pushItems = useCallback((items, { alert } = { alert: false }) => {
    if (!items.length) return
    const stamped = items.map((item) => createEvent(item))
    setHistory((current) => [...stamped, ...current].slice(0, 80))
    if (alert) {
      const criticals = stamped.filter((item) => item.priority === 'critical')
      if (criticals.length) setCritical(criticals[criticals.length - 1])
      const alertable = stamped.filter(
        (item) => item.priority === 'critical' || item.priority === 'high' || item.priority === 'normal' || item.level === 'alert' || item.level === 'warning',
      )
      if (alertable.length) setAlerts((current) => [...alertable, ...current].slice(0, 40))
    }
  }, [])

  const handleSample = useCallback(
    (sample) => {
      const currentSettings = settingsRef.current
      const track = tracking.update(sample, currentSettings)
      const trackPoint =
        track.measured && track.box ? referencePoint(track.box, currentSettings.trackPoint || 'center') : null
      const analysis = {
        ...sample,
        useTrack: true,
        trackPoint,
        hold: track.mode === 'uncertain' || track.mode === 'lost',
        suppressLoss: track.lockedId != null,
      }
      const movementResult = evaluateMovement(analysis, currentSettings)
      const boundaryResult = interactingRef.current
        ? { events: [] }
        : evaluateBoundary(analysis, shapesRef.current, currentSettings)

      const notable = []
      if (movementResult.status !== statusRef.current) {
        const previous = statusRef.current
        statusRef.current = movementResult.status
        const worthLogging =
          movementResult.status !== 'detected' && !(previous === 'no_baby' && movementResult.status === 'no_baby')
        if (worthLogging && !movementResult.event) {
          notable.push({
            type: 'status',
            level: 'info',
            message: MOVEMENT_LABELS[movementResult.status],
          })
        }
      }
      if (track.events?.length) notable.push(...track.events)
      if (movementResult.event) notable.push(movementResult.event)
      notable.push(...boundaryResult.events)
      const trackingLost = notable.filter((item) => item.type === 'tracking_lost')
      const otherEvents = notable.filter((item) => item.type !== 'tracking_lost')
      pushItems(otherEvents, { alert: armedRef.current })
      pushItems(trackingLost, { alert: true })

      const now = performance.now()
      if (fpsRef.current.stamp === 0) fpsRef.current.stamp = now
      fpsRef.current.frames += 1
      if (now - fpsRef.current.stamp >= 1000) {
        const measured = (fpsRef.current.frames * 1000) / (now - fpsRef.current.stamp)
        fpsRef.current = { frames: 0, stamp: now }
        setFps(measured)
      }

    },
    [evaluateBoundary, evaluateMovement, pushItems, tracking],
  )

  useEffect(() => {
    shapesRef.current = shapes
    settingsRef.current = settings
    armedRef.current = monitoring
    sampleRef.current = handleSample
  })

  const camera = useCamera(sampleRef)
  const yolo = useYOLO({
    enabled: camera.status === 'live',
    videoRef: camera.videoRef,
    fps: settings.inferenceFps,
    confidence: settings.confidence,
    onResultRef: sampleRef,
  })

  useEffect(() => {
    localStorage.setItem(SHAPES_KEY, JSON.stringify(shapes))
  }, [shapes])

  useEffect(() => {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  }, [settings])

  const forgetTracking = useCallback(() => {
    statusRef.current = 'no_baby'
    fpsRef.current = { frames: 0, stamp: 0 }
    setFps(0)
    resetMovement()
    resetBoundary()
    tracking.reset()
    yolo.resetTracker()
  }, [resetBoundary, resetMovement, tracking, yolo])

  useEffect(() => {
    if (camera.disconnectTick === 0 || camera.disconnectTick === cameraAlertRef.current) return
    cameraAlertRef.current = camera.disconnectTick
    setCameraWarning(true)
    pushItems([cameraDisconnectEvent()], { alert: true })
    setMonitoring(false)
    forgetTracking()
  }, [camera.disconnectTick, forgetTracking, pushItems])

  useEffect(() => {
    function onVisibility() {
      if (document.hidden) return
      noteMovementGap()
      noteBoundaryGap()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [noteBoundaryGap, noteMovementGap])

  const updateShape = useCallback(
    (id, patch) => {
      if (patch == null) {
        setShapes((current) => current.filter((shape) => shape.id !== id))
        setSelectedId((current) => (current === id ? null : current))
        resetBoundary()
        return
      }
      setShapes((current) => current.map((shape) => (shape.id === id ? { ...shape, ...patch } : shape)))
    },
    [resetBoundary],
  )

  const commitShape = useCallback(
    (shape) => {
      setShapes((current) => [...current, shape])
      setSelectedId(shape.id)
      resetBoundary()
    },
    [resetBoundary],
  )

  const beginInteraction = useCallback(() => {
    interactingRef.current = true
  }, [])

  const endInteraction = useCallback(() => {
    resetBoundary()
    interactingRef.current = false
  }, [resetBoundary])

  function deleteSelected() {
    if (!selectedId) return
    updateShape(selectedId, null)
  }

  function clearShapes() {
    setShapes([])
    setSelectedId(null)
    resetBoundary()
  }

  function placeDemoCrib() {
    commitShape({
      id: crypto.randomUUID(),
      type: 'rect',
      color: '#f0b429',
      name: 'Demo crib',
      ...DEMO_CRIB,
    })
  }

  function toggleMonitoring() {
    setMonitoring((value) => {
      const next = !value
      if (next) {
        resetBoundary()
        resetMovement()
        statusRef.current = 'no_baby'
      }
      return next
    })
  }

  async function toggleNotifications(event) {
    event.preventDefault()
    if (settings.notificationsEnabled) {
      setSettings((current) => ({ ...current, notificationsEnabled: false }))
      return
    }
    const result = await requestNotificationPermission()
    setPermission(result)
    if (result === 'granted') {
      setNotificationNote('')
      setSettings((current) => ({ ...current, notificationsEnabled: true }))
      return
    }
    if (result === 'unsupported') {
      setNotificationNote('This browser does not support notifications.')
      return
    }
    setNotificationNote('Notification permission was not granted.')
  }

  function onModelFile(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) yolo.reload(file)
  }

  function onDeviceChange(id) {
    camera.setDeviceId(id)
    if (camera.status === 'live') camera.start(id)
  }

  const cameraLabel =
    camera.status === 'live'
      ? 'Camera live'
      : camera.status === 'demo'
        ? 'Simulated demo'
        : camera.status === 'starting'
          ? 'Connecting'
          : camera.status === 'error'
            ? 'Camera error'
            : 'Camera off'

  const modelLabel =
    yolo.status === 'ready'
      ? `YOLO ready (${yolo.info?.device || 'device'})`
      : yolo.status === 'loading'
        ? 'YOLO loading'
        : yolo.status === 'error'
          ? 'YOLO error'
          : 'YOLO idle'

  const closedShapeCount = shapes.filter((shape) => shape.type !== 'line').length
  const running = camera.status === 'live' || camera.status === 'demo'

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <p className="eyebrow">Local sleep monitor</p>
          <h1>Baby Monitor</h1>
        </div>
        <div className="status-pills" aria-label="System status">
          <span className={`pill ${camera.status === 'live' ? 'good' : camera.status === 'demo' ? 'warn' : ''}`}>
            {cameraLabel}
          </span>
          <span className={`pill ${yolo.status === 'ready' ? 'good' : yolo.status === 'error' ? 'danger' : ''}`}>
            {modelLabel}
          </span>
          <span className={`pill ${monitoring ? 'good' : ''}`}>{monitoring ? 'Monitoring on' : 'Monitoring off'}</span>
        </div>
      </header>
      <p className="disclaimer">
        Person detection is not baby identification. Lock the box that is your baby. A locked track can be lost, and a
        lost or uncertain track is not proof the baby is safe. Video stays in this browser and is not uploaded. This is
        a monitoring aid, not a certified infant safety device.
      </p>
      {cameraWarning && (
        <div className="banner warning camera-warning" role="alert">
          Camera disconnected. Tracking has stopped. A missing picture is not a sign the baby is safe.
        </div>
      )}
      <CriticalAlertBanner
        alert={critical}
        soundEnabled={settings.soundEnabled}
        notificationsEnabled={settings.notificationsEnabled}
        onAcknowledge={() => {
          stopAlarm()
          setCritical(null)
        }}
      />
      {yolo.error && <p className="form-error banner-inline">{yolo.error}</p>}

      <main className="workspace">
        <CameraFeed
          videoRef={camera.videoRef}
          status={camera.status}
          error={camera.error}
          devices={camera.devices}
          deviceId={camera.deviceId}
          onDeviceChange={onDeviceChange}
          onStart={() => {
            setCameraWarning(false)
            forgetTracking()
            camera.start()
          }}
          onStop={() => {
            setMonitoring(false)
            forgetTracking()
            camera.stop()
          }}
          onDemo={() => {
            setCameraWarning(false)
            setMonitoring(false)
            forgetTracking()
            camera.startDemo()
          }}
          onDemoWake={camera.triggerDemoWake}
          onDemoLoss={camera.triggerDemoLoss}
          monitoring={monitoring}
          onToggleMonitoring={toggleMonitoring}
        >
          <MonitoringCanvas
            videoWidth={camera.videoSize.width}
            videoHeight={camera.videoSize.height}
            shapes={shapes}
            onChangeShape={updateShape}
            onCommitShape={commitShape}
            tool={tool}
            color={color}
            selectedId={selectedId}
            onSelect={setSelectedId}
            detection={
              running
                ? {
                    mode: tracking.snapshot.mode,
                    simulated: tracking.snapshot.simulated,
                  }
                : null
            }
            boxesRef={tracking.boxesRef}
            trackPoint={settings.trackPoint}
            onSelectTrack={tracking.select}
            onInteractionStart={beginInteraction}
            onInteractionEnd={endInteraction}
          />
          <div className="hud">
            <span>{fps > 0 ? `${fps.toFixed(1)} FPS` : 'FPS —'}</span>
            <span>
              {tracking.snapshot.mode === 'locked'
                ? 'BABY LOCKED'
                : tracking.snapshot.mode === 'lost'
                  ? 'BABY TRACKING LOST'
                  : tracking.snapshot.mode === 'uncertain'
                    ? 'TRACKING UNCERTAIN'
                    : tracking.snapshot.mode === 'selected'
                      ? 'Baby selected'
                      : running
                        ? 'Click the baby box'
                        : 'Waiting'}
            </span>
            {tracking.snapshot.detectionConfidence != null && (
              <span>{Math.round(tracking.snapshot.detectionConfidence * 100)}% detection</span>
            )}
            {tracking.snapshot.simulated && <span>Simulated</span>}
          </div>
        </CameraFeed>

        <aside className="sidebar">
          <TrackingStatus
            track={tracking.snapshot}
            movementStatus={running ? movement.snapshot.status : 'no_baby'}
            speed={movement.snapshot.speed}
            inside={boundary.inside}
            boundaryCount={closedShapeCount}
            monitoring={monitoring}
            fps={fps}
            trackingMin={settings.trackingMin ?? 0.35}
            onSelectHint={tracking.notice}
            onLock={() => tracking.lock(settings)}
            onUnlock={tracking.unlock}
            onReacquire={() => tracking.reacquire(settings)}
            onReset={() => {
              tracking.reset()
              yolo.resetTracker()
              resetMovement()
              resetBoundary()
              statusRef.current = 'no_baby'
            }}
          />
          <DrawingToolbar
            tool={tool}
            color={color}
            selectedId={selectedId}
            shapeCount={shapes.length}
            onToolChange={setTool}
            onColorChange={setColor}
            onDelete={deleteSelected}
            onClear={clearShapes}
            onPlaceDemoCrib={placeDemoCrib}
            demoActive={camera.status === 'demo'}
          />
          <SettingsPanel
            settings={settings}
            onChange={setSettings}
            notificationPermission={permission}
            notificationNote={notificationNote}
            onToggleNotifications={toggleNotifications}
            modelStatus={yolo.status}
            onModelFile={onModelFile}
          />
        </aside>
      </main>

      <section className="bottom">
        <StatusPanel
          movementStatus={running ? movement.snapshot.status : 'no_baby'}
          speed={movement.snapshot.speed}
          inside={boundary.inside}
          closedShapeCount={closedShapeCount}
          confidence={tracking.snapshot.detectionConfidence || 0}
          personDetected={Boolean(running && tracking.snapshot.detectionConfidence != null && tracking.snapshot.mode !== 'lost')}
          personCount={tracking.snapshot.display?.filter((box) => !box.predicted).length || 0}
          simulated={camera.status === 'demo'}
          fps={fps}
          monitoring={monitoring}
        />
        <EventHistory events={history} />
        <AlertManager
          alerts={alerts}
          soundEnabled={settings.soundEnabled}
          notificationsEnabled={settings.notificationsEnabled}
          criticalActive={Boolean(critical)}
        />
      </section>
    </div>
  )
}
