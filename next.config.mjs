import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { withWorkflow } from 'workflow/next'

const emulating = process.env.NOTICELENS_EMULATORS === '1' && !process.env.VERCEL
const firebaseProject = process.env.FIREBASE_PROJECT_ID || ''
const cloud = emulating || /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(firebaseProject)
// Serve Firebase's OAuth helper on the app origin for browsers that isolate
// third-party storage. The destination is always the project's own host.
const proxyAuth = cloud && !emulating && !!process.env.FIREBASE_AUTH_DOMAIN
const frames = emulating
  ? 'http://127.0.0.1:9099'
  : cloud
    ? `'self' https://${firebaseProject}.firebaseapp.com https://accounts.google.com`
    : "'self'"
const services = emulating
  ? ' http://127.0.0.1:9099 http://127.0.0.1:8080 http://127.0.0.1:9199 https://apis.google.com'
  : cloud
    ? ' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://firestore.googleapis.com https://firebasestorage.googleapis.com https://apis.google.com'
    : ''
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
      (cloud ? ' https://apis.google.com' : '') +
      "; worker-src 'self' blob:; media-src 'self' data:; img-src 'self' blob: data:; font-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' blob: data:" +
      (process.env.NODE_ENV === 'development' ? ' ws:' : '') +
      services +
      '; frame-src ' +
      frames +
      "; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  },
]
// This public ID ties the HTML, client JS and offline shell to a single build.
const shellBuild = randomUUID()
// Keep the tiny WebVTT tracks available without competing with the video download.
const demoTrack = (language) =>
  'data:text/vtt;base64,' + readFileSync(`public/demo-${language}.vtt`, 'base64')
const config = {
  env: {
    NEXT_PUBLIC_NOTICE_BUILD: shellBuild,
    NEXT_PUBLIC_DEMO_EN: demoTrack('en'),
    NEXT_PUBLIC_DEMO_AM: demoTrack('am'),
  },
  poweredByHeader: false,
  devIndicators: false,
  serverExternalPackages: ['@google/genai', 'web-push'],
  compiler: {
    // The host can collect public/ as soon as Next finishes. Generate the
    // worker before that snapshot, when the hashed client assets exist.
    async runAfterProductionCompile({ distDir, projectDir }) {
      const { writeWorker } = await import('./scripts/sw.mjs')
      await writeWorker(distDir, projectDir, shellBuild)
    },
  },
  async headers() {
    // The helper embeds its own same-origin iframe. Keep the app's DENY
    // frame policy and CSP on all other routes.
    return [
      { source: proxyAuth ? '/:path((?!__/auth/).*)' : '/:path*', headers },
      ...(proxyAuth
        ? [
            {
              source: '/__/auth/:path*',
              headers: [
                { key: 'Cache-Control', value: 'private, no-store, max-age=0' },
                { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
                { key: 'Referrer-Policy', value: 'no-referrer' },
              ],
            },
          ]
        : []),
      {
        source: '/sw.js',
        headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }],
      },
    ]
  },
}

export default withWorkflow(config)
