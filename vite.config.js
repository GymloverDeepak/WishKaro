import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'))

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  define: {
    'import.meta.env.VITE_APP_VERSION': JSON.stringify(version),
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    // Android System WebView and evergreen browsers both support ES2020.
    target: 'es2020',
  },
  // Unit tests (Node). Canvas/font tests run in real Chrome: scripts/test-browser.mjs.
  test: {
    include: ['tests/unit/**/*.test.js'],
    environment: 'node',
  },
})
