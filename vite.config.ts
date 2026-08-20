import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const strictPort = env.VITE_STRICT_PORT === 'true'
  const devHost = env.VITE_DEV_HOST || '127.0.0.1'
  const securityHeaders = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'X-Robots-Tag': 'noindex, nofollow, noarchive, nosnippet, noimageindex',
  }

  return {
    plugins: [react(), tailwindcss()],
    build: {
      target: 'es2022',
      sourcemap: false,
      cssCodeSplit: true,
      chunkSizeWarningLimit: 600,
    },
    server: {
      port: 4173,
      strictPort,
      host: devHost,
      headers: securityHeaders,
      proxy: {
        '/api': {
          target: env.VITE_DEV_API_TARGET || 'http://127.0.0.1:5120',
          changeOrigin: true,
        },
        '/health': {
          target: env.VITE_DEV_API_TARGET || 'http://127.0.0.1:5120',
          changeOrigin: true,
        },
      },
    },
    preview: {
      headers: securityHeaders,
    },
  }
})
