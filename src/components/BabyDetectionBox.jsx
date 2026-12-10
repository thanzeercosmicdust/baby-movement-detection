import { useEffect, useRef } from 'react'
import { advanceBoxMotion, createBoxMotion, hitDetectionBox } from '../utils/boxMotion.js'
import { formatTrackId } from '../utils/trackingUtils.js'

function labelFor(box, mode, simulated) {
  if (box.lost) return 'BABY TRACKING LOST'
  if (box.uncertain || box.predicted) return 'UNCERTAIN'
  if (mode === 'locked') return 'BABY LOCKED'
  const confidence = Math.round((box.conf || 0) * 100)
  const id = box.id == null ? 'no id' : formatTrackId(box.id)
  const prefix = simulated ? 'Sim ' : ''
  const selected = box.selected ? ' · selected' : ''
  return `${prefix}${id} ${confidence}%${selected}`
}

function colorFor(box, mode, simulated) {
  if (box.lost) return '#ff6b6b'
  if (box.uncertain || box.predicted) return '#f0b429'
  if (box.candidate) return '#7eb6ff'
  if (mode === 'locked' || box.selected) return simulated ? '#f0b429' : '#3ecf8e'
  return '#3ecf8e'
}

function drawBox(ctx, box, contentRect, mode, simulated, trackPoint) {
  const x = contentRect.x + box.x1 * contentRect.width
  const y = contentRect.y + box.y1 * contentRect.height
  const width = (box.x2 - box.x1) * contentRect.width
  const height = (box.y2 - box.y1) * contentRect.height
  if (width < 1 || height < 1) return
  const color = colorFor(box, mode, simulated)
  const label = labelFor(box, mode, simulated)
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = box.selected || mode === 'locked' ? 3 : 2
  ctx.setLineDash(box.predicted || box.lost ? [8, 6] : [])
  ctx.strokeRect(x, y, width, height)
  ctx.setLineDash([])
  ctx.fillStyle = color
  const dotY = trackPoint === 'bottom' ? y + height : y + height / 2
  ctx.beginPath()
  ctx.arc(x + width / 2, dotY, 4, 0, Math.PI * 2)
  ctx.fill()
  ctx.font = '13px Segoe UI, sans-serif'
  const labelWidth = Math.min(168, Math.max(108, ctx.measureText(label).width + 12))
  const labelY = Math.max(contentRect.y, y - 22)
  ctx.fillStyle = 'rgba(12, 18, 16, 0.88)'
  ctx.fillRect(x, labelY, labelWidth, 20)
  ctx.fillStyle = '#e8f0eb'
  ctx.textBaseline = 'top'
  ctx.fillText(label, x + 6, labelY + 4)
  ctx.restore()
}

function prepareContext(canvas, width, height) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const bitmapWidth = Math.max(1, Math.round(width * dpr))
  const bitmapHeight = Math.max(1, Math.round(height * dpr))
  if (canvas.width !== bitmapWidth || canvas.height !== bitmapHeight) {
    canvas.width = bitmapWidth
    canvas.height = bitmapHeight
  }
  const ctx = canvas.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  return ctx
}

export default function BabyDetectionBox({ active, boxesRef, contentRect, width, height, mode, simulated, trackPoint, onSelectTrack }) {
  const canvasRef = useRef(null)
  const visualRef = useRef([])
  const selectRef = useRef(onSelectTrack)
  const viewRef = useRef({})
  viewRef.current = { active, contentRect, width, height, mode, simulated, trackPoint }
  selectRef.current = onSelectTrack

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined

    const pointInCanvas = (event) => {
      const bounds = canvas.getBoundingClientRect()
      return { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
    }

    const onPointerDown = (event) => {
      const view = viewRef.current
      if (!view.active || !canvas.parentElement?.contains(event.target)) return
      if (event.target?.closest?.('button, a, input, select, textarea, label')) return
      const hit = hitDetectionBox(visualRef.current, pointInCanvas(event), view.contentRect, view.mode)
      if (!hit) return
      event.preventDefault()
      event.stopPropagation()
      selectRef.current?.(hit.id)
    }

    window.addEventListener('pointerdown', onPointerDown, true)
    if (!active) {
      const ctx = canvas.getContext('2d')
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      visualRef.current = []
      return () => window.removeEventListener('pointerdown', onPointerDown, true)
    }

    const motion = createBoxMotion()
    let raf = 0
    let last = performance.now()

    const tick = (now) => {
      raf = requestAnimationFrame(tick)
      const view = viewRef.current
      const dt = Math.min(64, now - last)
      last = now
      const paintWidth = view.width || canvas.clientWidth || 1
      const paintHeight = view.height || canvas.clientHeight || 1
      const ctx = prepareContext(canvas, paintWidth, paintHeight)
      ctx.clearRect(0, 0, paintWidth, paintHeight)
      if (!view.contentRect?.width) {
        visualRef.current = []
        return
      }
      const visual = advanceBoxMotion(motion, boxesRef?.current, dt, now)
      visualRef.current = visual
      for (const box of visual) {
        drawBox(ctx, box, view.contentRect, view.mode, view.simulated, view.trackPoint)
      }
    }

    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointerdown', onPointerDown, true)
    }
  }, [active, boxesRef])

  return <canvas ref={canvasRef} className="detection-layer" aria-hidden="true" />
}
