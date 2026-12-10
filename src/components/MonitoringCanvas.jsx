import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Circle, Group, Layer, Line, Rect, Stage, Transformer } from 'react-konva'
import BabyDetectionBox from './BabyDetectionBox.jsx'
import { clamp } from '../utils/boundaryUtils.js'
import {
  getVideoContentRect,
  normalizedToStage,
  pointerInsideContent,
  stageToNormalized,
} from '../utils/detectionUtils.js'

function clampPoint(point) {
  return {
    x: clamp(point.x, -0.05, 1.05),
    y: clamp(point.y, -0.05, 1.05),
  }
}

function normalizeRect(a, b) {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(b.x - a.x),
    height: Math.abs(b.y - a.y),
  }
}

function circleRadius(origin, current, aspect) {
  const safeAspect = aspect > 0 ? aspect : 1
  const dx = current.x - origin.x
  const dy = (current.y - origin.y) / safeAspect
  return Math.hypot(dx, dy)
}

const BoundaryLayer = memo(function BoundaryLayer({
  shapes,
  draft,
  tool,
  color,
  selectedId,
  contentRect,
  aspect,
  onSelect,
  onChange,
  onInteractionStart,
  onInteractionEnd,
}) {
  const trRef = useRef(null)
  const nodeRefs = useRef({})
  const interactive = tool === 'select'

  useEffect(() => {
    const transformer = trRef.current
    if (!transformer) return
    const selected = shapes.find((shape) => shape.id === selectedId)
    const node = selected?.type === 'rect' ? nodeRefs.current[selectedId] : null
    transformer.nodes(node ? [node] : [])
    transformer.getLayer()?.batchDraw()
  }, [contentRect, selectedId, shapes, tool])

  function commitRect(id, node) {
    const scaleX = node.scaleX()
    const scaleY = node.scaleY()
    const width = Math.max(8, node.width() * scaleX)
    const height = Math.max(8, node.height() * scaleY)
    node.scaleX(1)
    node.scaleY(1)
    onChange(id, {
      x: clamp((node.x() - contentRect.x) / contentRect.width, -0.25, 1.25),
      y: clamp((node.y() - contentRect.y) / contentRect.height, -0.25, 1.25),
      width: Math.max(0.01, width / contentRect.width),
      height: Math.max(0.01, height / contentRect.height),
    })
  }

  let draftRect = null
  if (draft?.type === 'rect' && draft.origin && draft.current) {
    const rect = normalizeRect(draft.origin, draft.current)
    draftRect = {
      x: contentRect.x + rect.x * contentRect.width,
      y: contentRect.y + rect.y * contentRect.height,
      width: rect.width * contentRect.width,
      height: rect.height * contentRect.height,
    }
  }

  return (
    <>
      {shapes.map((shape) => {
        if (shape.type === 'rect') {
          return (
            <Rect
              key={shape.id}
              ref={(node) => {
                nodeRefs.current[shape.id] = node
              }}
              x={contentRect.x + shape.x * contentRect.width}
              y={contentRect.y + shape.y * contentRect.height}
              width={shape.width * contentRect.width}
              height={shape.height * contentRect.height}
              stroke={shape.color}
              strokeWidth={shape.id === selectedId ? 3 : 2}
              dash={[8, 6]}
              draggable={interactive}
              listening={interactive}
              onMouseDown={(event) => {
                event.cancelBubble = true
                onSelect(shape.id)
              }}
              onTouchStart={(event) => {
                event.cancelBubble = true
                onSelect(shape.id)
              }}
              onDragStart={onInteractionStart}
              onDragEnd={(event) => {
                commitRect(shape.id, event.target)
                onInteractionEnd()
              }}
              onTransformStart={onInteractionStart}
              onTransformEnd={(event) => {
                commitRect(shape.id, event.target)
                onInteractionEnd()
              }}
            />
          )
        }

        if (shape.type === 'circle') {
          const center = normalizedToStage(shape.cx, shape.cy, contentRect)
          const radius = shape.r * contentRect.width
          return (
            <Group key={shape.id} listening={interactive}>
              <Circle
                x={center.x}
                y={center.y}
                radius={radius}
                stroke={shape.color}
                strokeWidth={shape.id === selectedId ? 3 : 2}
                dash={[8, 6]}
                draggable={interactive}
                onMouseDown={(event) => {
                  event.cancelBubble = true
                  onSelect(shape.id)
                }}
                onTouchStart={(event) => {
                  event.cancelBubble = true
                  onSelect(shape.id)
                }}
                onDragStart={(event) => {
                  event.cancelBubble = true
                  onInteractionStart()
                }}
                onDragEnd={(event) => {
                  const next = stageToNormalized(event.target.x(), event.target.y(), contentRect)
                  onChange(shape.id, {
                    cx: clamp(next.x, -0.25, 1.25),
                    cy: clamp(next.y, -0.25, 1.25),
                  })
                  onInteractionEnd()
                }}
              />
              {interactive && shape.id === selectedId && (
                <Circle
                  x={center.x + radius}
                  y={center.y}
                  radius={7}
                  fill="#f4f7f5"
                  stroke={shape.color}
                  strokeWidth={2}
                  draggable
                  onMouseDown={(event) => {
                    event.cancelBubble = true
                  }}
                  onDragStart={(event) => {
                    event.cancelBubble = true
                    onInteractionStart()
                  }}
                  onDragMove={(event) => {
                    const pixelRadius = Math.hypot(event.target.x() - center.x, event.target.y() - center.y)
                    onChange(shape.id, { r: Math.max(0.01, pixelRadius / contentRect.width) })
                  }}
                  onDragEnd={onInteractionEnd}
                />
              )}
            </Group>
          )
        }

        if (shape.type === 'line' || shape.type === 'polygon') {
          const flat = []
          for (const point of shape.points || []) {
            const stagePoint = normalizedToStage(point.x, point.y, contentRect)
            flat.push(stagePoint.x, stagePoint.y)
          }
          return (
            <Group
              key={shape.id}
              draggable={interactive}
              listening={interactive}
              onMouseDown={(event) => {
                event.cancelBubble = true
                onSelect(shape.id)
              }}
              onTouchStart={(event) => {
                event.cancelBubble = true
                onSelect(shape.id)
              }}
              onDragStart={onInteractionStart}
              onDragEnd={(event) => {
                const node = event.target
                const dx = node.x() / contentRect.width
                const dy = node.y() / contentRect.height
                node.position({ x: 0, y: 0 })
                onChange(shape.id, {
                  points: (shape.points || []).map((point) => ({
                    x: clamp(point.x + dx, -0.25, 1.25),
                    y: clamp(point.y + dy, -0.25, 1.25),
                  })),
                })
                onInteractionEnd()
              }}
            >
              <Line
                points={flat}
                closed={shape.type === 'polygon'}
                stroke={shape.color}
                strokeWidth={shape.id === selectedId ? 3 : 2}
                dash={[8, 6]}
                hitStrokeWidth={18}
              />
              {interactive &&
                shape.id === selectedId &&
                (shape.points || []).map((point, index) => {
                  const stagePoint = normalizedToStage(point.x, point.y, contentRect)
                  return (
                    <Circle
                      key={`${shape.id}-${index}`}
                      x={stagePoint.x}
                      y={stagePoint.y}
                      radius={7}
                      fill="#f4f7f5"
                      stroke={shape.color}
                      strokeWidth={2}
                      draggable
                      onMouseDown={(event) => {
                        event.cancelBubble = true
                      }}
                      onDragStart={(event) => {
                        event.cancelBubble = true
                        onInteractionStart()
                      }}
                      onDragMove={(event) => {
                        const next = stageToNormalized(event.target.x(), event.target.y(), contentRect)
                        onChange(shape.id, {
                          points: shape.points.map((item, itemIndex) =>
                            itemIndex === index
                              ? { x: clamp(next.x, -0.25, 1.25), y: clamp(next.y, -0.25, 1.25) }
                              : item,
                          ),
                        })
                      }}
                      onDragEnd={onInteractionEnd}
                    />
                  )
                })}
            </Group>
          )
        }
        return null
      })}

      {draftRect && (
        <Rect
          x={draftRect.x}
          y={draftRect.y}
          width={draftRect.width}
          height={draftRect.height}
          stroke={color}
          strokeWidth={2}
          dash={[4, 4]}
          listening={false}
        />
      )}
      {draft?.type === 'circle' && draft.origin && draft.current && (
        <Circle
          x={contentRect.x + draft.origin.x * contentRect.width}
          y={contentRect.y + draft.origin.y * contentRect.height}
          radius={Math.max(1, circleRadius(draft.origin, draft.current, aspect) * contentRect.width)}
          stroke={color}
          strokeWidth={2}
          dash={[4, 4]}
          listening={false}
        />
      )}
      {draft?.type === 'line' && draft.origin && draft.current && (
        <Line
          points={[
            contentRect.x + draft.origin.x * contentRect.width,
            contentRect.y + draft.origin.y * contentRect.height,
            contentRect.x + draft.current.x * contentRect.width,
            contentRect.y + draft.current.y * contentRect.height,
          ]}
          stroke={color}
          strokeWidth={2}
          dash={[4, 4]}
          listening={false}
        />
      )}
      {draft?.type === 'polygon' && draft.points?.length > 0 && (
        <Line
          points={[...draft.points, ...(draft.cursor ? [draft.cursor] : [])].flatMap((point) => {
            const stagePoint = normalizedToStage(point.x, point.y, contentRect)
            return [stagePoint.x, stagePoint.y]
          })}
          stroke={color}
          strokeWidth={2}
          dash={[4, 4]}
          listening={false}
        />
      )}
      {interactive && (
        <Transformer
          ref={trRef}
          rotateEnabled={false}
          flipEnabled={false}
          boundBoxFunc={(oldBox, newBox) => {
            if (newBox.width < 12 || newBox.height < 12) return oldBox
            return newBox
          }}
        />
      )}
    </>
  )
})

export default function MonitoringCanvas({
  videoWidth,
  videoHeight,
  shapes,
  onChangeShape,
  onCommitShape,
  tool,
  color,
  selectedId,
  onSelect,
  detection,
  boxesRef,
  trackPoint,
  onSelectTrack,
  onInteractionStart,
  onInteractionEnd,
}) {
  const hostRef = useRef(null)
  const stageRef = useRef(null)
  const [size, setSize] = useState({ width: 1, height: 1 })
  const [draft, setDraft] = useState(null)
  const [seenTool, setSeenTool] = useState(tool)
  const draftRef = useRef(null)
  const finishing = useRef(false)

  if (tool !== seenTool) {
    setSeenTool(tool)
    if (tool !== 'polygon' && draft?.type === 'polygon') {
      setDraft(null)
    }
  }

  useEffect(() => {
    const element = hostRef.current
    if (!element) return undefined
    const observer = new ResizeObserver(() => {
      const rect = element.getBoundingClientRect()
      setSize({
        width: Math.max(1, Math.round(rect.width)),
        height: Math.max(1, Math.round(rect.height)),
      })
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const contentRect = useMemo(
    () => getVideoContentRect(size.width, size.height, videoWidth, videoHeight),
    [size.height, size.width, videoHeight, videoWidth],
  )
  const aspect = videoWidth > 0 && videoHeight > 0 ? videoWidth / videoHeight : 1
  const ready = videoWidth > 0 && videoHeight > 0

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const container = stage.container()
    container.style.touchAction = 'none'
    container.style.background = 'transparent'
  }, [size])

  const closePolygon = useCallback(
    (points) => {
      if (!points || points.length < 3) return
      onCommitShape({
        id: crypto.randomUUID(),
        type: 'polygon',
        color,
        points,
      })
      draftRef.current = null
      setDraft(null)
    },
    [color, onCommitShape],
  )

  useEffect(() => {
    function onKey(event) {
      const tag = event.target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if ((event.key === 'Delete' || event.key === 'Backspace') && selectedId) {
        event.preventDefault()
        onChangeShape(selectedId, null)
      }
      if (event.key === 'Escape') {
        draftRef.current = null
        setDraft(null)
      }
      if (event.key === 'Enter' && draft?.type === 'polygon') {
        closePolygon(draft.points)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [closePolygon, draft, onChangeShape, selectedId])

  function pointerPosition() {
    return stageRef.current?.getPointerPosition() || null
  }

  const finishDraft = useCallback(() => {
    const next = draftRef.current
    if (!next || next.type === 'polygon' || finishing.current) return
    finishing.current = true
    setDraft(null)
    draftRef.current = null
    if (next.type === 'rect') {
      const rect = normalizeRect(next.origin, next.current)
      if (rect.width >= 0.01 && rect.height >= 0.01) {
        onCommitShape({ id: crypto.randomUUID(), type: 'rect', color, ...rect })
      }
    } else if (next.type === 'circle') {
      const radius = circleRadius(next.origin, next.current, aspect)
      if (radius >= 0.01) {
        onCommitShape({
          id: crypto.randomUUID(),
          type: 'circle',
          color,
          cx: next.origin.x,
          cy: next.origin.y,
          r: radius,
        })
      }
    } else if (next.type === 'line' && next.origin && next.current) {
      const length = Math.hypot(next.current.x - next.origin.x, next.current.y - next.origin.y)
      if (length >= 0.02) {
        onCommitShape({
          id: crypto.randomUUID(),
          type: 'line',
          color,
          points: [next.origin, next.current],
        })
      }
    }
    onInteractionEnd()
    finishing.current = false
  }, [aspect, color, onCommitShape, onInteractionEnd])

  useEffect(() => {
    if (!draft || draft.type === 'polygon') return undefined
    function finish() {
      finishDraft()
    }
    window.addEventListener('mouseup', finish)
    window.addEventListener('touchend', finish)
    return () => {
      window.removeEventListener('mouseup', finish)
      window.removeEventListener('touchend', finish)
    }
  }, [draft, finishDraft])

  function onPointerDown(event) {
    if (!ready) return
    if (tool === 'select') {
      const stage = event.target?.getStage?.()
      if (stage && event.target === stage) onSelect(null)
      return
    }
    const position = pointerPosition()
    if (!position || !pointerInsideContent(position, contentRect)) return
    const norm = clampPoint(stageToNormalized(position.x, position.y, contentRect))
    if (tool === 'polygon') {
      const points = draft?.type === 'polygon' ? draft.points : []
      if (points.length >= 3) {
        const first = normalizedToStage(points[0].x, points[0].y, contentRect)
        if (Math.hypot(position.x - first.x, position.y - first.y) < 14) {
          closePolygon(points)
          return
        }
      }
      setDraft({ type: 'polygon', points: [...points, norm], cursor: norm })
      return
    }
    onInteractionStart()
    const nextDraft = { type: tool, origin: norm, current: norm }
    draftRef.current = nextDraft
    setDraft(nextDraft)
  }

  function onPointerMove(event) {
    if (event.evt?.cancelable && String(event.evt.type || '').startsWith('touch')) {
      event.evt.preventDefault()
    }
    if (!draftRef.current) return
    const position = pointerPosition()
    if (!position) return
    const norm = clampPoint(stageToNormalized(position.x, position.y, contentRect))
    setDraft((current) => {
      if (!current) return current
      const next = current.type === 'polygon' ? { ...current, cursor: norm } : { ...current, current: norm }
      draftRef.current = next
      return next
    })
  }

  return (
    <div ref={hostRef} className="konva-host">
      <Stage
        ref={stageRef}
        width={size.width}
        height={size.height}
        onMouseDown={onPointerDown}
        onMouseMove={onPointerMove}
        onMouseUp={finishDraft}
        onTouchStart={onPointerDown}
        onTouchMove={onPointerMove}
        onTouchEnd={finishDraft}
        onDblClick={() => {
          if (draft?.type === 'polygon') closePolygon(draft.points)
        }}
      >
        <Layer>
          <BoundaryLayer
            shapes={shapes}
            draft={draft}
            tool={tool}
            color={color}
            selectedId={selectedId}
            contentRect={contentRect}
            aspect={aspect}
            onSelect={onSelect}
            onChange={onChangeShape}
            onInteractionStart={onInteractionStart}
            onInteractionEnd={onInteractionEnd}
          />
        </Layer>
      </Stage>
      <BabyDetectionBox
        active={Boolean(detection)}
        boxesRef={boxesRef}
        contentRect={contentRect}
        width={size.width}
        height={size.height}
        mode={detection?.mode}
        simulated={Boolean(detection?.simulated)}
        trackPoint={trackPoint}
        onSelectTrack={onSelectTrack}
      />
      {draft?.type === 'polygon' && draft.points.length >= 3 && (
        <button type="button" className="close-polygon" onClick={() => closePolygon(draft.points)}>
          Close polygon
        </button>
      )}
    </div>
  )
}
