import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'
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

// The shared API client reads process.env.NEXT_PUBLIC_*; Vite has no `process`, so those names are replaced at build time.
//
// PRIVATE MODE (Tailscale). Set ADMIN_TAILNET_HOST to this machine's private name (for example
// my-pc.tail1234.ts.net) and run `tailscale serve --bg 5174`. The browser then talks ONLY to this dev server, which
// forwards /api to the backend, so the backend never has to accept the private address. Off by default.
//
// ADMIN_BACKEND_URL: which backend to forward /api to. Defaults to the local backend (http://localhost:8000); set it
// to a deployed backend's address (for example https://soa-jaago-backend.onrender.com) once that backend exists.
//
// ADMIN_DOOR_KEY: if the deployed backend has its own ADMIN_DOOR_KEY set (apps/accounts/doorkey.py), set the same
// value here. This dev server then attaches it to every forwarded admin request, so the browser itself never has
// to know it.
const env = { ...loadEnv(process.env.NODE_ENV === 'production' ? 'production' : 'development', process.cwd(), ''), ...process.env }
const tailnetHost = process.env.ADMIN_TAILNET_HOST ?? ''
const backendUrl = (process.env.ADMIN_BACKEND_URL || 'http://localhost:8000').replace(/\/+$/, '')
const doorKey = process.env.ADMIN_DOOR_KEY ?? ''
const apiUrl = tailnetHost
  ? '/api/v1'
  : (env.VITE_API_URL || env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1')

export default defineConfig({
  plugins: [react(), adminHtml()],
  define: {
    'process.env.NEXT_PUBLIC_API_URL': JSON.stringify(apiUrl),
    'process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID': JSON.stringify(''),
    'process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY': JSON.stringify(env.VITE_TURNSTILE_SITE_KEY || env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ''),
    'process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY': JSON.stringify(env.VITE_RECAPTCHA_SITE_KEY || env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || ''),
  },
  server: {
    port: 5174,
    strictPort: true,
    ...(tailnetHost
      ? {
          allowedHosts: [tailnetHost],
          proxy: {
            '/api': {
              target: backendUrl,
              changeOrigin: true,
              // the backend's CSRF check compares the Origin header with its own address: make them match
              configure: (proxy) => {
                proxy.on('proxyReq', (req) => {
                  req.setHeader('origin', backendUrl)
                  if (doorKey) req.setHeader('X-Admin-Door-Key', doorKey)
                })
              },
            },
          },
        }
      : {}),
  },
  preview: { port: 4174 },
  build: {
    outDir: 'dist-admin',
    emptyOutDir: true,
    rollupOptions: { input: fileURLToPath(new URL('./admin/index.html', import.meta.url)) },
  },
})
