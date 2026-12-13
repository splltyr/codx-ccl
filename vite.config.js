import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function liteRoutePlugin() {
  const rewriteLite = (req, _res, next) => {
    if (req.url) {
      const [pathname, query] = req.url.split('?')
      if (pathname === '/lite' || pathname === '/lite/') {
        req.url = '/lite/index.html' + (query ? `?${query}` : '')
      }
    }
    next()
  }

  return {
    name: 'codx-lite-route',
    configureServer(server) {
      server.middlewares.use(rewriteLite)
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewriteLite)
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    liteRoutePlugin(),
    tailwindcss(),
    react(),
  ],
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        lite: resolve(import.meta.dirname, 'lite/index.html'),
      },
    },
  },
})

