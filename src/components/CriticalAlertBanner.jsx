import { useEffect } from 'react'
import { formatClock, showBrowserNotification, startAlarm, stopAlarm } from '../utils/alertUtils.js'

export default function CriticalAlertBanner({ alert, soundEnabled, notificationsEnabled, onAcknowledge }) {
  useEffect(() => {
    if (!alert) return undefined
    if (notificationsEnabled) showBrowserNotification('Baby Monitor', alert.message, `critical-${alert.id}`)
    if (!soundEnabled) {
      stopAlarm()
      return undefined
    }
    startAlarm('critical')
    return () => stopAlarm()
  }, [alert, notificationsEnabled, soundEnabled])

  if (!alert) return null

  return (
    <div className="critical-banner" role="alert" data-testid="critical-banner">
      <div>
        <p className="critical-kicker">Level 3 · stays until you acknowledge it</p>
        <p className="critical-message">{alert.message}</p>
        <p className="critical-meta">
          {formatClock(alert.timestamp)}
          {alert.boundaryName ? ` · ${alert.boundaryName}` : ''}
        </p>
        <p className="hint critical-hint">
          This is a monitoring aid, not a certified safety device. Returning inside the boundary does not clear this
          alert.
        </p>
      </div>
      <div className="track-actions">
        <button type="button" onClick={() => stopAlarm()}>
          Stop alarm
        </button>
        <button type="button" onClick={onAcknowledge}>
          Acknowledge alert
        </button>
      </div>
    </div>
  )
}
