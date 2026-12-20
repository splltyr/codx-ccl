import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function mpaRoutePlugin() {
  const rewriteRoutes = (req, _res, next) => {
    if (req.url) {
      const [pathname, query] = req.url.split('?')
      const suffix = query ? `?${query}` : ''
      if (pathname === '/lite' || pathname === '/lite/') {
        req.url = '/lite/index.html' + suffix
      } else if (pathname === '/pass' || pathname === '/pass/' || pathname.startsWith('/pass/')) {
        if (!pathname.includes('.')) {
          req.url = '/pass/index.html' + suffix
        }
      } else if (pathname === '/admin' || pathname === '/admin/' || pathname.startsWith('/admin/')) {
        if (!pathname.includes('.')) {
          req.url = '/admin/index.html' + suffix
        }
      }
    }
    next()
  }

  return {
    name: 'codx-mpa-routes',
    configureServer(server) {
      server.middlewares.use(rewriteRoutes)
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewriteRoutes)
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    mpaRoutePlugin(),
    tailwindcss(),
    react(),
  ],
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        lite: resolve(import.meta.dirname, 'lite/index.html'),
        admin: resolve(import.meta.dirname, 'admin/index.html'),
        pass: resolve(import.meta.dirname, 'pass/index.html'),
      },
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('html5-qrcode')) return 'vendor-qr-scanner';
            if (id.includes('qrcode')) return 'vendor-qr-gen';
            if (id.includes('three')) return 'vendor-three';
            if (id.includes('firebase')) return 'vendor-firebase';
            if (id.includes('framer-motion')) return 'vendor-motion';
          }
          return undefined;
        },
      },
    },
  },
})
