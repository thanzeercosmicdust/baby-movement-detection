import { access, mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const MODEL_URL = 'https://github.com/ultralytics/assets/releases/download/v8.4.0/yolo26n.onnx'
const dest = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'models', 'yolo26n.onnx')

async function exists(path) {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

if (await exists(dest)) {
  console.log(`Model already present at ${dest}`)
  process.exit(0)
}

console.log(`Downloading ${MODEL_URL}`)
const response = await fetch(MODEL_URL)
if (!response.ok) {
  console.error(`Download failed: HTTP ${response.status}`)
  process.exit(1)
}

await mkdir(dirname(dest), { recursive: true })
const bytes = Buffer.from(await response.arrayBuffer())
await writeFile(dest, bytes)
console.log(`Saved ${bytes.length} bytes to ${dest}`)
