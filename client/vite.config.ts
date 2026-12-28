import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // 5174 leaves 5173 free for other projects. strictPort: fail rather than
    // quietly start on a different address.
    port: 5174,
    strictPort: true,
    // Keeps the address that was opened, which is how the server knows a sitter's.
    proxy: { '/api': { target: `http://127.0.0.1:${process.env.API_PORT ?? 3011}`, changeOrigin: false } },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
})
