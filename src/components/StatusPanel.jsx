import { MOVEMENT_LABELS } from '../utils/detectionUtils.js'

export default function StatusPanel({
  movementStatus,
  speed,
  inside,
  closedShapeCount,
  confidence,
  personDetected,
  personCount,
  simulated,
  fps,
  monitoring,
}) {
  const insideLabel =
    closedShapeCount === 0 ? 'No closed boundary' : inside === true ? 'Inside boundary' : inside === false ? 'Outside boundary' : 'Learning position'

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Detection</h2>
        {simulated && <span className="pill warn">Simulated</span>}
      </div>
      <p className="status-title" data-testid="movement-status">
        {MOVEMENT_LABELS[movementStatus] || MOVEMENT_LABELS.no_baby}
      </p>
      {movementStatus === 'possible_wake' && (
        <p className="hint">Movement alone does not confirm the baby is awake.</p>
      )}
      <dl className="stats">
        <div>
          <dt>Boundary</dt>
          <dd data-testid="inside-status">{insideLabel}</dd>
        </div>
        <div>
          <dt>Confidence</dt>
          <dd>{personDetected ? `${Math.round(confidence * 100)}%` : '—'}</dd>
        </div>
        <div>
          <dt>Sample rate</dt>
          <dd>{fps > 0 ? `${fps.toFixed(1)} FPS` : '—'}</dd>
        </div>
        <div>
          <dt>Motion</dt>
          <dd>{personDetected ? speed.toFixed(2) : '0.00'}</dd>
        </div>
      </dl>
      {personCount > 1 && (
        <p className="hint">
          {personCount} people detected. The largest person box is tracked. This is not identity recognition.
        </p>
      )}
      <p className="hint">{monitoring ? 'Monitoring is armed.' : 'Monitoring is off. Events are recorded, alerts are not sent.'}</p>
    </section>
  )
}
