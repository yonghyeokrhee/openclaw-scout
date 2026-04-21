import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const apiTarget = `http://127.0.0.1:${process.env.OPENCLAW_SCOUT_API_PORT ?? '4318'}`

export default defineConfig({
  plugins: [react()],
  server: {
    port: 4317,
    host: '127.0.0.1',
    proxy: {
      '/api': apiTarget
    }
  },
  preview: {
    port: 4173,
    host: '127.0.0.1',
    proxy: {
      '/api': apiTarget
    }
  }
})
