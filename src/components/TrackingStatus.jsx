import { formatClock } from '../utils/alertUtils.js'
import { formatTrackId } from '../utils/trackingUtils.js'
import BoundaryStatus from './BoundaryStatus.jsx'
import MovementStatus from './MovementStatus.jsx'

const HEADLINES = {
  idle: 'BABY TRACKING: NOT LOCKED',
  selected: 'BABY TRACKING: SELECTED',
  locked: 'BABY TRACKING: LOCKED',
  uncertain: 'BABY TRACKING: UNCERTAIN',
  lost: 'BABY TRACKING LOST',
}

function quality(mode, confidence, minimum) {
  if (mode === 'lost') return 'LOST'
  if (mode === 'uncertain') return 'UNCERTAIN'
  if (mode === 'locked') return confidence >= minimum ? 'STABLE' : 'UNCERTAIN'
  return '—'
}

function seenLabel(value) {
  if (!value) return '—'
  if (value < 1e11) return 'Just now'
  return formatClock(value)
}

export default function TrackingStatus({
  track,
  movementStatus,
  speed,
  inside,
  boundaryCount,
  monitoring,
  fps,
  trackingMin,
  onSelectHint,
  onLock,
  onUnlock,
  onReacquire,
  onReset,
}) {
  const mode = track?.mode || 'idle'
  const detection = track?.detectionConfidence
  const trackingConfidence = track?.trackingConfidence || 0
  const locked = mode === 'locked' || mode === 'uncertain' || mode === 'lost'

  return (
    <section className="panel" data-testid="tracking-status">
      <div className="panel-head">
        <h2>Tracking</h2>
        {track?.simulated && <span className="pill warn">Simulated ids</span>}
      </div>
      <p className={`status-title ${mode === 'lost' ? 'danger-text' : ''}`} data-testid="lock-status">
        {HEADLINES[mode] || HEADLINES.idle}
      </p>
      <dl className="stats">
        <div>
          <dt>Target ID</dt>
          <dd>{formatTrackId(track?.lockedId ?? track?.selectedId)}</dd>
        </div>
        <div>
          <dt>Detection</dt>
          <dd>{detection != null ? `${Math.round(detection * 100)}%` : '—'}</dd>
        </div>
        <div>
          <dt>Tracking</dt>
          <dd>{quality(mode, trackingConfidence, trackingMin)}</dd>
        </div>
        <div>
          <dt>Last detection</dt>
          <dd>{seenLabel(track?.lastSeenAt)}</dd>
        </div>
        {mode === 'lost' && (
          <div>
            <dt>Lost at</dt>
            <dd>{seenLabel(track?.lostAt)}</dd>
          </div>
        )}
        <div>
          <dt>Inference</dt>
          <dd>{fps > 0 ? `${fps.toFixed(1)} FPS` : '—'}</dd>
        </div>
      </dl>
      <MovementStatus status={movementStatus} speed={speed} held={mode === 'uncertain' || mode === 'lost'} />
      <BoundaryStatus mode={mode} inside={inside} boundaryCount={boundaryCount} monitoring={monitoring} />
      <div className="track-actions">
        <button type="button" data-testid="lock-baby" onClick={onLock} disabled={track?.selectedId == null}>
          Lock Baby
        </button>
        <button type="button" onClick={onUnlock} disabled={!locked}>
          Unlock
        </button>
        <button type="button" onClick={onReacquire} disabled={!locked}>
          Reacquire
        </button>
        <button type="button" onClick={onReset}>
          Reset
        </button>
      </div>
      <p className="hint">
        {onSelectHint ||
          'Click a person box, then Lock Baby. After that, only that track id stays on screen. Demo ids are simulated. A live camera uses ByteTrack ids from YOLO.'}
      </p>
      {mode !== 'locked' && (
        <p className="hint">An unlocked or lost track is not evidence the baby is safe.</p>
      )}
    </section>
  )
}
