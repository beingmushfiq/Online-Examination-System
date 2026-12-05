import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
  build: {
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('react-router') || id.includes('react-dom') || id.includes('/react/')) {
              return 'react-vendor'
            }
            if (id.includes('recharts') || id.includes('d3-') || id.includes('victory-vendor')) {
              return 'charts-vendor'
            }
            if (id.includes('motion') || id.includes('gsap') || id.includes('lenis')) {
              return 'motion-vendor'
            }
            if (id.includes('@radix-ui') || id.includes('sonner')) {
              return 'ui-vendor'
            }
            if (id.includes('@tanstack/react-query') || id.includes('axios')) {
              return 'data-vendor'
            }
          }
          return undefined
        },
      },
    },
  },
})
