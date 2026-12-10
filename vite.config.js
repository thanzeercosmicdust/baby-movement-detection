import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Threaded ONNX Runtime needs cross-origin isolation for SharedArrayBuffer.
// `credentialless` keeps CDN scripts usable when they do not send CORP.
const isolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'credentialless',
}

export default defineConfig({
  plugins: [react()],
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
