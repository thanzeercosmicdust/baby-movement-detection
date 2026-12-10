export default function SettingsPanel({
  settings,
  onChange,
  notificationPermission,
  notificationNote,
  onToggleNotifications,
  modelStatus,
  onModelFile,
}) {
  function update(patch) {
    onChange({ ...settings, ...patch })
  }

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Monitoring</h2>
      </div>
      <fieldset>
        <legend>Alert when</legend>
        {[
          ['enter', 'Entering a boundary'],
          ['leave', 'Leaving a boundary'],
          ['both', 'Entering or leaving'],
        ].map(([value, label]) => (
          <label key={value} className="choice">
            <input
              type="radio"
              name="monitor-mode"
              value={value}
              checked={settings.mode === value}
              onChange={() => update({ mode: value })}
            />
            {label}
          </label>
        ))}
      </fieldset>

      <label className="field">
        <span>Confirm detections ({settings.confirmFrames})</span>
        <input
          type="range"
          min="1"
          max="8"
          value={settings.confirmFrames}
          onChange={(event) => update({ confirmFrames: Number(event.target.value) })}
        />
      </label>
      <label className="field">
        <span>Alert cooldown ({Math.round(settings.cooldownMs / 1000)}s)</span>
        <input
          type="range"
          min="2"
          max="60"
          value={Math.round(settings.cooldownMs / 1000)}
          onChange={(event) => update({ cooldownMs: Number(event.target.value) * 1000 })}
        />
      </label>
      <label className="field">
        <span>Inference target ({settings.inferenceFps} FPS)</span>
        <input
          type="range"
          min="8"
          max="20"
          value={settings.inferenceFps}
          onChange={(event) => update({ inferenceFps: Number(event.target.value) })}
        />
      </label>
      <label className="field">
        <span>Confidence ({settings.confidence.toFixed(2)})</span>
        <input
          type="range"
          min="0.15"
          max="0.8"
          step="0.01"
          value={settings.confidence}
          onChange={(event) => update({ confidence: Number(event.target.value) })}
        />
      </label>

      <label className="field">
        <span>Wake-up movement ({Math.round((settings.wakeDurationMs ?? 800) / 100) / 10}s)</span>
        <input
          type="range"
          min="0.4"
          max="5"
          step="0.2"
          value={(settings.wakeDurationMs ?? 800) / 1000}
          onChange={(event) => update({ wakeDurationMs: Number(event.target.value) * 1000 })}
        />
      </label>
      <label className="field">
        <span>Tracking point</span>
        <select value={settings.trackPoint || 'center'} onChange={(event) => update({ trackPoint: event.target.value })}>
          <option value="center">Center of the box</option>
          <option value="bottom">Bottom center of the box</option>
        </select>
      </label>
      <label className="field">
        <span>Tracking confidence ({(settings.trackingMin ?? 0.35).toFixed(2)})</span>
        <input
          type="range"
          min="0.15"
          max="0.8"
          step="0.01"
          value={settings.trackingMin ?? 0.35}
          onChange={(event) => update({ trackingMin: Number(event.target.value) })}
        />
      </label>
      <label className="field">
        <span>Occlusion coast ({settings.coastFrames ?? 8} frames)</span>
        <input
          type="range"
          min="2"
          max="20"
          value={settings.coastFrames ?? 8}
          onChange={(event) => update({ coastFrames: Number(event.target.value) })}
        />
      </label>
      <label className="field">
        <span>Boundary hysteresis ({(settings.hysteresis ?? 0.02).toFixed(2)})</span>
        <input
          type="range"
          min="0"
          max="0.08"
          step="0.005"
          value={settings.hysteresis ?? 0.02}
          onChange={(event) => update({ hysteresis: Number(event.target.value) })}
        />
      </label>
      <label className="field">
        <span>Movement sensitivity</span>
        <select
          value={settings.sensitivity}
          onChange={(event) => update({ sensitivity: event.target.value })}
        >
          <option value="low">Low — fewer movement alerts</option>
          <option value="medium">Medium</option>
          <option value="high">High — more sensitive</option>
        </select>
      </label>

      <label className="choice">
        <input
          type="checkbox"
          checked={settings.soundEnabled}
          onChange={(event) => update({ soundEnabled: event.target.checked })}
        />
        Sound alerts
      </label>
      <label className="choice">
        <input
          type="checkbox"
          checked={settings.notificationsEnabled}
          onChange={onToggleNotifications}
        />
        Browser notifications
        {notificationPermission === 'denied' && <span className="muted"> — blocked</span>}
        {notificationPermission === 'unsupported' && <span className="muted"> — unsupported</span>}
      </label>
      {notificationNote && <p className="form-error">{notificationNote}</p>}
      <label className="choice">
        <input
          type="checkbox"
          checked={settings.alertOnDetectionLoss}
          onChange={(event) => update({ alertOnDetectionLoss: event.target.checked })}
        />
        Alert when detection is lost
      </label>

      <div className="model-row">
        <p className="hint">
          {modelStatus === 'loading' && 'Loading YOLO26n. The first run also downloads the ONNX runtime.'}
          {modelStatus === 'ready' && 'Live monitoring uses the loaded YOLO model. Demo mode does not.'}
          {modelStatus === 'error' && 'Model failed to load. Download it or choose an ONNX file.'}
          {modelStatus === 'idle' && 'The model has not started loading.'}
        </p>
        <label className="file-button">
          Load ONNX
          <input
            type="file"
            accept=".onnx,application/octet-stream"
            onChange={onModelFile}
          />
        </label>
      </div>
    </section>
  )
}
