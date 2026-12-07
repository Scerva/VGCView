import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  base: '/VGCView/',
  plugins: [tailwindcss(), react()],
  test: {
    environment: 'jsdom',
    globals: true,
  },
} as Parameters<typeof defineConfig>[0])
