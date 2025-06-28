/// <reference types="vitest" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  define: {
    // Expose VAPI_OFFLINE flag as a global
    '__VAPI_OFFLINE__': JSON.stringify(process.env.VITE_VAPI_OFFLINE === 'true')
  },
  server: {
    proxy: {
      '/api': {
        target: 'https://api.jonas-470.workers.dev',
        changeOrigin: true,
        secure: true,
      }
    }
  },
  preview: {
    proxy: {
      '/api': {
        target: 'https://api.jonas-470.workers.dev',
        changeOrigin: true,
        secure: true,
      }
    }
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  }
})
