import { formatClock } from '../utils/alertUtils.js'

const PRIORITY = {
  critical: 'Critical',
  high: 'High',
  normal: 'Normal',
}

export default function AlertHistory({ alerts }) {
  if (!alerts.length) {
    return <p className="hint">Armed alerts show up here, with a sound and a browser notification when those are enabled.</p>
  }

  return (
    <ul className="log" data-testid="alert-list">
      {alerts.map((alert) => (
        <li key={alert.id}>
          <time dateTime={new Date(alert.timestamp).toISOString()}>{formatClock(alert.timestamp)}</time>
          <span>
            {alert.priority ? `${PRIORITY[alert.priority] || alert.priority}: ` : ''}
            {alert.message}
            {alert.boundaryName ? ` (${alert.boundaryName})` : ''}
          </span>
        </li>
      ))}
    </ul>
  )
}
