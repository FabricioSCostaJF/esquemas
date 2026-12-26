import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: { target: ['chrome110', 'firefox115', 'safari16'], outDir: '../dist', emptyOutDir: true },
})
