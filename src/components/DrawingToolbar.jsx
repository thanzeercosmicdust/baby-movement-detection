import { BOUNDARY_COLORS } from '../utils/detectionUtils.js'

const TOOLS = [
  { id: 'rect', label: 'Rectangle' },
  { id: 'circle', label: 'Circle' },
  { id: 'line', label: 'Line' },
  { id: 'polygon', label: 'Polygon' },
  { id: 'select', label: 'Select / Move' },
]

export default function DrawingToolbar({
  tool,
  color,
  selectedId,
  shapeCount,
  onToolChange,
  onColorChange,
  onDelete,
  onClear,
  onPlaceDemoCrib,
  demoActive,
}) {
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Boundaries</h2>
        <span className="muted">{shapeCount}</span>
      </div>
      <div className="tool-grid" role="toolbar" aria-label="Drawing tools">
        {TOOLS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={tool === item.id ? 'tool active' : 'tool'}
            onClick={() => onToolChange(item.id)}
            aria-pressed={tool === item.id}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="swatches" role="listbox" aria-label="Boundary color">
        {BOUNDARY_COLORS.map((swatch) => (
          <button
            key={swatch}
            type="button"
            className={color === swatch ? 'swatch selected' : 'swatch'}
            style={{ background: swatch }}
            aria-label={`Color ${swatch}`}
            aria-selected={color === swatch}
            onClick={() => onColorChange(swatch)}
          />
        ))}
      </div>
      <div className="button-row">
        <button type="button" onClick={onDelete} disabled={!selectedId}>
          Delete selected
        </button>
        <button type="button" onClick={onClear} disabled={shapeCount === 0}>
          Clear all
        </button>
      </div>
      {demoActive && (
        <button type="button" className="wide" data-testid="place-crib" onClick={onPlaceDemoCrib}>
          Place demo crib boundary
        </button>
      )}
      <p className="hint">
        Draw on the video. Shapes are stored against the camera frame, so they stay aligned when the
        window changes size. For a line, the left side of its direction counts as entering.
      </p>
      <p className="hint">Rectangle, circle, and polygon use click-drag. Polygon clicks add corners. Press Enter or Close polygon to finish. Delete removes the selection.</p>
    </section>
  )
}
