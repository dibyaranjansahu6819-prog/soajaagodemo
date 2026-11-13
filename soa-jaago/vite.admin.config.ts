import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { fileURLToPath } from 'node:url'

// SOA JAAGO admin portal — a separate app on its own port.
//   npm run dev:admin    → http://localhost:5174
//   npm run build:admin  → dist-admin/  (deploy to admin.soajaago.com)
// It shares src/ (components, data, context) with the member site but has its
// own entry (admin/index.html → src/admin/main.tsx) and its own login.

/** Serve admin/index.html for every page navigation (/, /login, /admin, /local-admin…). */
function adminHtml(): Plugin {
  return {
    name: 'jaago-admin-html',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const url = req.url ?? '/'
        const path = url.split('?')[0]
        const isPage =
          req.method === 'GET' &&
          (req.headers.accept ?? '').includes('text/html') &&
          !path.startsWith('/@') &&
          !path.startsWith('/src/') &&
          !path.startsWith('/node_modules/') &&
          !/\.[a-z0-9]+$/i.test(path)
        if (isPage) req.url = '/admin/index.html'
        next()
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), adminHtml()],
  server: { port: 5174, strictPort: true },
  preview: { port: 4174 },
  build: {
    outDir: 'dist-admin',
    emptyOutDir: true,
    rollupOptions: { input: fileURLToPath(new URL('./admin/index.html', import.meta.url)) },
  },
})
