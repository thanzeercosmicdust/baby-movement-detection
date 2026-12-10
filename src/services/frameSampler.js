/** Longest side sent to YOLO. The live video stays full size; only the model sees this. */
export const INFERENCE_MAX_EDGE = 640

export function frameSampleSize(sourceWidth, sourceHeight, maxEdge = INFERENCE_MAX_EDGE) {
  if (!sourceWidth || !sourceHeight) return { width: 0, height: 0 }
  const longest = Math.max(sourceWidth, sourceHeight)
  const scale = Math.min(1, maxEdge / longest)
  return {
    width: Math.max(1, Math.round(sourceWidth * scale)),
    height: Math.max(1, Math.round(sourceHeight * scale)),
  }
}

let sample = null

function sampleSurface(width, height) {
  if (typeof OffscreenCanvas !== 'undefined') {
    try {
      const canvas = new OffscreenCanvas(width, height)
      const context = canvas.getContext('2d', { alpha: false, willReadFrequently: true })
      if (context) return { canvas, context }
    } catch {
      // Fall through to a DOM canvas when OffscreenCanvas cannot read pixels.
    }
  }
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return { canvas, context: canvas.getContext('2d', { alpha: false, willReadFrequently: true }) }
}

/**
 * Copy the current video frame at the inference size and return pixels.
 * Passing ImageData skips the library's full-resolution readback.
 */
export function sampleVideoFrame(video, maxEdge = INFERENCE_MAX_EDGE) {
  const sourceWidth = video?.videoWidth || 0
  const sourceHeight = video?.videoHeight || 0
  const size = frameSampleSize(sourceWidth, sourceHeight, maxEdge)
  if (!size.width || !size.height) return null
  if (!sample || sample.canvas.width !== size.width || sample.canvas.height !== size.height) {
    sample = sampleSurface(size.width, size.height)
  }
  const { context } = sample
  if (!context) return null
  context.imageSmoothingEnabled = true
  context.drawImage(video, 0, 0, size.width, size.height)
  return context.getImageData(0, 0, size.width, size.height)
}
