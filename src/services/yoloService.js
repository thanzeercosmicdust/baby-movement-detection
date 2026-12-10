import { YOLO } from '@ultralytics/yolo'

/** Same-origin path. GitHub release URLs omit CORS headers, so the browser cannot load them directly. */
export const DEFAULT_MODEL_URL = '/models/yolo26n.onnx'

let model = null
let loadToken = 0

export function hasModel() {
  return Boolean(model)
}

/**
 * Load an ONNX (or TFLite) YOLO model with the official browser API:
 * `YOLO.load(source, { device: 'auto' })`, then `model.predict(video, options)`.
 * `auto` uses WebGPU when the browser has an adapter and otherwise falls back to CPU/wasm.
 */
export async function loadYoloModel(source = DEFAULT_MODEL_URL) {
  const token = ++loadToken
  let next
  try {
    next = await YOLO.load(source, { device: 'auto' })
  } catch (error) {
    if (token !== loadToken) {
      const cancelled = new Error('Model load cancelled.')
      cancelled.code = 'cancelled'
      throw cancelled
    }
    const message = String(error?.message || error)
    if (message.includes('404') || message.toLowerCase().includes('failed to fetch')) {
      throw new Error(
        'Could not load /models/yolo26n.onnx. This deploy is missing the model file. Redeploy so the build can download it, or choose an ONNX file with Load ONNX. The browser cannot download the GitHub release directly because it does not send CORS headers.',
      )
    }
    throw error
  }

  if (token !== loadToken) {
    next.free()
    const cancelled = new Error('Model load cancelled.')
    cancelled.code = 'cancelled'
    throw cancelled
  }

  if (model && model !== next) model.free()
  model = next
  return {
    task: next.task,
    device: next.device,
    names: { ...next.names },
  }
}

export async function predictFrame(image, options) {
  if (!model) throw new Error('YOLO model is not loaded.')
  return model.predict(image, options)
}

/**
 * ByteTrack lives in @ultralytics/yolo (`model.track`). No extra tracker package.
 * `bytetrack.yaml` is the webcam tracker: boxes can include a persistent `id`.
 */
export async function trackFrame(image, options = {}) {
  if (!model) throw new Error('YOLO model is not loaded.')
  const { tracker = 'bytetrack.yaml', ...rest } = options
  return model.track(image, { tracker, ...rest })
}

export function resetYoloTracker() {
  model?.resetTracker()
}

export function freeYoloModel() {
  loadToken += 1
  if (!model) return
  model.free()
  model = null
}
