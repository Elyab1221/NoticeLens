import { withWorkflow } from 'workflow/next'

const headers = [
  { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  {
    key: 'Content-Security-Policy',
    value:
      "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'" +
      (process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : '') +
      "; worker-src 'self' blob:; img-src 'self' blob: data:; font-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' blob: data:" +
      (process.env.NODE_ENV === 'development' ? ' ws:' : '') +
      "; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  },
]
const config = {
  poweredByHeader: false,
  devIndicators: false,
  serverExternalPackages: ['@google/genai', 'web-push'],
  compiler: {
    // The host can collect public/ as soon as Next finishes. Generate the
    // worker before that snapshot, when the hashed client assets exist.
    async runAfterProductionCompile({ distDir, projectDir }) {
      const { writeWorker } = await import('./scripts/sw.mjs')
      await writeWorker(distDir, projectDir)
    },
  },
  async headers() {
    return [
      { source: '/:path*', headers },
      { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache, must-revalidate' }] },
    ]
  },
}

export default withWorkflow(config)
