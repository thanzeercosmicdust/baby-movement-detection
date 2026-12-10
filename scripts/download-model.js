import { realpathSync } from 'node:fs'
import { mkdir, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const MODEL_URL = 'https://github.com/ultralytics/assets/releases/download/v8.4.0/yolo26n.onnx'
const MIN_BYTES = 1_000_000

export const modelDest = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'public',
  'models',
  'yolo26n.onnx',
)

async function fileSize(path) {
  try {
    const info = await stat(path)
    return info.size
  } catch {
    return 0
  }
}

let inFlight = null

export function downloadModel() {
  if (!inFlight) {
    inFlight = downloadModelOnce().finally(() => {
      inFlight = null
    })
  }
  return inFlight
}

async function downloadModelOnce() {
  const current = await fileSize(modelDest)
  if (current >= MIN_BYTES) {
    console.log(`Model already present at ${modelDest} (${current} bytes)`)
    return modelDest
  }

  console.log(`Downloading ${MODEL_URL}`)
  const response = await fetch(MODEL_URL, {
    redirect: 'follow',
    headers: { 'User-Agent': 'baby-detection-model-download' },
  })
  if (!response.ok) {
    throw new Error(`Download failed: HTTP ${response.status} ${response.statusText}`)
  }

  await mkdir(dirname(modelDest), { recursive: true })
  const bytes = Buffer.from(await response.arrayBuffer())
  if (bytes.length < MIN_BYTES) {
    throw new Error(
      `Download looked incomplete (${bytes.length} bytes from ${MODEL_URL}). Refusing to save it as the YOLO model.`,
    )
  }

  await writeFile(modelDest, bytes)
  console.log(`Saved ${bytes.length} bytes to ${modelDest}`)
  return modelDest
}

function isDirectRun() {
  const entry = process.argv[1]
  if (!entry) return false
  try {
    const invoked = realpathSync(entry)
    const self = fileURLToPath(import.meta.url)
    return process.platform === 'win32'
      ? invoked.toLowerCase() === self.toLowerCase()
      : invoked === self
  } catch {
    return false
  }
}

if (isDirectRun()) {
  try {
    await downloadModel()
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  }
}
