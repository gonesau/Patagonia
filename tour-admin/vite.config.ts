import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'

const VENDOR_CHUNK_GROUPS = [
  { name: 'vendor-react', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/ },
  { name: 'vendor-firebase', test: /node_modules[\\/](@firebase|firebase)[\\/]/ },
  { name: 'vendor-charts', test: /node_modules[\\/](recharts|d3-[^\\/]+|victory-vendor)[\\/]/ },
  { name: 'vendor-calendar', test: /node_modules[\\/](@fullcalendar|preact)[\\/]/ },
]

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  optimizeDeps: {
    include: [
      '@fullcalendar/core',
      '@fullcalendar/react',
      '@fullcalendar/daygrid',
      '@fullcalendar/timegrid',
      '@fullcalendar/interaction',
    ],
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: VENDOR_CHUNK_GROUPS,
        },
      },
    },
  },
})
