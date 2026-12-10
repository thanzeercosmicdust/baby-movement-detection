import { formatClock } from '../utils/alertUtils.js'

export default function EventHistory({ events }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Event history</h2>
      </div>
      {events.length === 0 ? (
        <p className="hint">Boundary crossings and movement changes will appear here.</p>
      ) : (
        <ul className="log">
          {events.map((event) => (
            <li key={event.id}>
              <time dateTime={new Date(event.timestamp).toISOString()}>{formatClock(event.timestamp)}</time>
              <span>{event.message}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
