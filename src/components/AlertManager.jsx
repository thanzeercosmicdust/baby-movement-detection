import { useEffect, useRef, useState } from 'react'
import { showBrowserNotification, startAlarm } from '../utils/alertUtils.js'
import AlertHistory from './AlertHistory.jsx'

export default function AlertManager({ alerts, soundEnabled, notificationsEnabled, criticalActive }) {
  const seen = useRef(null)
  const [banner, setBanner] = useState(null)

  useEffect(() => {
    const latest = alerts[0]
    if (!latest || latest.id === seen.current || latest.priority === 'critical') return
    seen.current = latest.id
    setBanner(latest)
    if (soundEnabled && !criticalActive) startAlarm(latest.priority || (latest.level === 'warning' ? 'high' : 'normal'))
    if (notificationsEnabled && latest.priority !== 'normal') {
      showBrowserNotification('Baby Monitor', latest.message, latest.type)
    }
    const timer = setTimeout(() => {
      setBanner((current) => (current?.id === latest.id ? null : current))
    }, latest.priority === 'high' ? 10000 : 6000)
    return () => clearTimeout(timer)
  }, [alerts, criticalActive, notificationsEnabled, soundEnabled])

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Alerts</h2>
      </div>
      {banner && (
        <div className={`banner ${banner.priority === 'high' || banner.level === 'warning' ? 'warning' : ''}`} role="status" data-testid="alert-banner">
          {banner.message}
        </div>
      )}
      <AlertHistory alerts={alerts} />
    </section>
  )
}
