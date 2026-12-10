export default function BoundaryStatus({ mode, inside, boundaryCount, monitoring }) {
  let label = 'LEARNING'
  if (mode === 'uncertain' || mode === 'lost') label = 'UNCERTAIN'
  else if (!boundaryCount) label = 'NO BOUNDARY'
  else if (inside === true) label = 'INSIDE'
  else if (inside === false) label = 'OUTSIDE'

  return (
    <div data-testid="boundary-panel">
      <p className="dash-line">
        <span>Boundary</span>
        <strong data-testid="boundary-state">{label}</strong>
      </p>
      <p className="dash-line">
        <span>Monitoring</span>
        <strong>{monitoring ? 'ACTIVE' : 'OFF'}</strong>
      </p>
      {(mode === 'uncertain' || mode === 'lost') && (
        <p className="hint">The last inside or outside result is not proof the baby is still there.</p>
      )}
    </div>
  )
}
