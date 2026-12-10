import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Threaded ONNX Runtime needs cross-origin isolation for SharedArrayBuffer.
// `credentialless` keeps CDN scripts usable when they do not send CORP.
const isolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'credentialless',
}

function downloadYoloModel() {
  return {
    name: 'download-yolo-model',
    apply: 'build',
    async buildStart() {
      const { downloadModel } = await import('./scripts/download-model.js')
      await downloadModel()
    },
  }
}

export default defineConfig({
  plugins: [react(), downloadYoloModel()],
  assetsInclude: ['**/*.wasm'],
  optimizeDeps: {
    exclude: ['@ultralytics/yolo'],
  },
  server: {
    headers: isolationHeaders,
  },
  preview: {
    headers: isolationHeaders,
  },
})
