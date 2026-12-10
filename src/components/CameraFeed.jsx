export default function CameraFeed({
  videoRef,
  status,
  error,
  devices,
  deviceId,
  onDeviceChange,
  onStart,
  onStop,
  onDemo,
  onDemoWake,
  onDemoLoss,
  monitoring,
  onToggleMonitoring,
  children,
}) {
  const running = status === 'live' || status === 'demo'
  const canMonitor = running

  return (
    <section className="panel stage-panel">
      <div className="panel-head">
        <h2>Live view</h2>
        {status === 'demo' && <span className="pill warn">Simulated data</span>}
        {status === 'live' && <span className="pill good">Camera live</span>}
        {status === 'starting' && <span className="pill">Connecting</span>}
      </div>
      <div className="stage-wrap">
        <video ref={videoRef} className="camera-video" playsInline muted autoPlay />
        {children}
        {!running && (
          <div className="stage-empty">
            <p>Start a camera, or run the simulated demo.</p>
            <p className="muted">Demo data is generated in the browser. It does not use YOLO.</p>
          </div>
        )}
      </div>
      {error && <p className="form-error">{error}</p>}
      <div className="camera-controls">
        <button type="button" className="primary" onClick={onStart} disabled={status === 'starting'}>
          {status === 'live' ? 'Restart camera' : 'Start camera'}
        </button>
        <button type="button" onClick={onStop} disabled={!running && status !== 'error'}>
          Stop
        </button>
        <button type="button" data-testid="start-demo" onClick={onDemo}>
          Simulated demo
        </button>
        <label className="device-picker">
          <span className="sr-only">Camera</span>
          <select
            value={deviceId}
            onChange={(event) => onDeviceChange(event.target.value)}
            aria-label="Camera"
          >
            {devices.length === 0 && <option value="">Default camera</option>}
            {devices.map((device, index) => (
              <option key={device.deviceId || index} value={device.deviceId}>
                {device.label || `Camera ${index + 1}`}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className={monitoring ? 'primary armed' : 'primary'}
          data-testid="start-monitoring"
          onClick={onToggleMonitoring}
          disabled={!canMonitor}
        >
          {monitoring ? 'Stop monitoring' : 'Start monitoring'}
        </button>
      </div>
      {status === 'demo' && (
        <div className="camera-controls">
          <button type="button" onClick={onDemoWake}>
            Simulate significant movement
          </button>
          <button type="button" onClick={onDemoLoss}>
            Simulate detection loss
          </button>
        </div>
      )}
    </section>
  )
}
