const LABELS = {
  no_baby: 'NO BABY',
  detected: 'DETECTED',
  still: 'STATIONARY',
  moving: 'MOVEMENT DETECTED',
  possible_wake: 'SIGNIFICANT MOVEMENT',
}

export default function MovementStatus({ status, speed, held }) {
  return (
    <div data-testid="movement-panel">
      <p className="dash-line">
        <span>Movement</span>
        <strong>{held ? 'HELD' : LABELS[status] || LABELS.no_baby}</strong>
      </p>
      <p className="dash-line">
        <span>Speed</span>
        <strong>{speed ? speed.toFixed(2) : '0.00'}</strong>
      </p>
      {status === 'possible_wake' && (
        <p className="hint">Sustained movement is only a possible wake-up indicator.</p>
      )}
      {held && <p className="hint">Movement is not being updated while tracking is uncertain or lost.</p>}
    </div>
  )
}
