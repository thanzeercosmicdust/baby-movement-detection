/** Drawn nursery used only by simulated demo mode. It is not a camera frame and not a YOLO result. */

export const DEMO_FRAME = { width: 960, height: 540 }

export const DEMO_CRIB = { x: 0.3, y: 0.24, width: 0.4, height: 0.52 }

function smoothstep(value) {
  const t = Math.min(1, Math.max(0, value))
  return t * t * (3 - 2 * t)
}

export function demoSubject(elapsedMs, flags) {
  const loop = 16000
  const t = elapsedMs % loop
  const inside = {
    x: DEMO_CRIB.x + DEMO_CRIB.width * 0.5,
    y: DEMO_CRIB.y + DEMO_CRIB.height * 0.62,
  }
  const outside = { x: 0.86, y: 0.7 }
  let x = inside.x
  let y = inside.y

  if (t < 5000) {
    x = inside.x + Math.sin(t / 400) * 0.004
    y = inside.y + Math.cos(t / 500) * 0.004
  } else if (t < 8200) {
    const p = smoothstep((t - 5000) / 3200)
    x = inside.x + (outside.x - inside.x) * p
    y = inside.y + (outside.y - inside.y) * p
  } else if (t < 11000) {
    x = outside.x + Math.sin(t / 320) * 0.006
    y = outside.y
  } else if (t < 14200) {
    const p = smoothstep((t - 11000) / 3200)
    x = outside.x + (inside.x - outside.x) * p
    y = outside.y + (inside.y - outside.y) * p
  } else {
    x = inside.x + Math.sin(t / 400) * 0.004
    y = inside.y
  }

  if (flags?.wake) {
    x += Math.sin(elapsedMs / 70) * 0.07
    y += Math.cos(elapsedMs / 90) * 0.04
  }

  return { x, y, hidden: Boolean(flags?.hidden) }
}

export function drawDemoFrame(ctx, elapsedMs, flags) {
  const { width, height } = DEMO_FRAME
  const subject = demoSubject(elapsedMs, flags)

  ctx.fillStyle = '#1a2420'
  ctx.fillRect(0, 0, width, height)
  ctx.fillStyle = '#121816'
  ctx.fillRect(0, height * 0.74, width, height * 0.26)

  const cribX = DEMO_CRIB.x * width
  const cribY = DEMO_CRIB.y * height
  const cribW = DEMO_CRIB.width * width
  const cribH = DEMO_CRIB.height * height
  ctx.fillStyle = '#24312c'
  ctx.fillRect(cribX, cribY, cribW, cribH)
  ctx.strokeStyle = '#8eaa9e'
  ctx.lineWidth = 6
  ctx.strokeRect(cribX, cribY, cribW, cribH)
  ctx.lineWidth = 3
  for (let i = 1; i < 6; i += 1) {
    const railX = cribX + (cribW / 6) * i
    ctx.beginPath()
    ctx.moveTo(railX, cribY)
    ctx.lineTo(railX, cribY + cribH)
    ctx.stroke()
  }

  let person = null
  if (!subject.hidden) {
    const cx = subject.x * width
    const cy = subject.y * height
    ctx.fillStyle = '#e7b89a'
    ctx.beginPath()
    ctx.ellipse(cx, cy - 52, 26, 30, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#d9dde3'
    ctx.fillRect(cx - 36, cy - 16, 72, 96)

    person = {
      id: 1,
      x1: cx - 55,
      y1: cy - 90,
      x2: cx + 55,
      y2: cy + 100,
      conf: 0.99,
      cls: 0,
      name: 'person',
    }
  }

  const otherX = ((elapsedMs % 9000) / 9000) * width
  const otherY = height * 0.16
  ctx.fillStyle = '#8ea0b5'
  ctx.fillRect(otherX - 18, otherY - 28, 36, 64)
  const other = {
    id: 2,
    x1: otherX - 22,
    y1: otherY - 36,
    x2: otherX + 22,
    y2: otherY + 40,
    conf: 0.86,
    cls: 0,
    name: 'person',
  }

  ctx.fillStyle = '#f0b429'
  ctx.font = '600 22px sans-serif'
  ctx.fillText('SIMULATED DEMO', 24, 40)
  ctx.fillStyle = '#d5e0da'
  ctx.font = '16px sans-serif'
  ctx.fillText('Not a camera. Not a YOLO detection.', 24, 66)

  const people = [person, other].filter(Boolean)
  return {
    simulated: true,
    person,
    people,
    personCount: people.length,
    frameWidth: width,
    frameHeight: height,
    at: performance.now(),
  }
}
