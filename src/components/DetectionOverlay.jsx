import { Circle, Rect, Text } from 'react-konva'

export default function DetectionOverlay({ person, contentRect, frameWidth, frameHeight, simulated }) {
  if (!person || !contentRect?.width || !frameWidth || !frameHeight) return null

  const x = contentRect.x + (person.x1 / frameWidth) * contentRect.width
  const y = contentRect.y + (person.y1 / frameHeight) * contentRect.height
  const width = ((person.x2 - person.x1) / frameWidth) * contentRect.width
  const height = ((person.y2 - person.y1) / frameHeight) * contentRect.height
  if (width <= 0 || height <= 0) return null

  const color = simulated ? '#f0b429' : '#3ecf8e'
  const confidence = Math.round((person.conf || 0) * 100)
  const label = simulated ? `Simulated person ${confidence}%` : `Person ${confidence}%`
  const labelWidth = Math.max(108, label.length * 7.2)

  return (
    <>
      <Rect
        x={x}
        y={y}
        width={width}
        height={height}
        stroke={color}
        strokeWidth={2}
        listening={false}
      />
      <Circle
        x={x + width / 2}
        y={y + height / 2}
        radius={4}
        fill={color}
        listening={false}
      />
      <Rect
        x={x}
        y={Math.max(contentRect.y, y - 22)}
        width={labelWidth}
        height={20}
        fill="rgba(12, 18, 16, 0.88)"
        listening={false}
      />
      <Text
        x={x + 6}
        y={Math.max(contentRect.y, y - 22) + 4}
        text={label}
        fontSize={13}
        fontFamily="Segoe UI, sans-serif"
        fill="#e8f0eb"
        listening={false}
      />
    </>
  )
}
