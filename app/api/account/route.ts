// Only Firebase web client identifiers are returned. No Admin credentials,
// signing secrets, host AI credentials or user data are part of this route.
export const dynamic = 'force-dynamic'
export function GET(request: Request) {
  const url = new URL(request.url)
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  const redirectDomain =
    url.protocol === 'https:' && url.host === process.env.FIREBASE_AUTH_DOMAIN
      ? url.host
      : undefined
  const emulator = process.env.NOTICELENS_EMULATORS === '1' && local && !process.env.VERCEL
  const projectId = emulator ? 'demo-noticelens' : process.env.FIREBASE_PROJECT_ID
  const apiKey = emulator ? 'demo-web-client' : process.env.FIREBASE_WEB_API_KEY
  const appId = emulator ? '1:123456789:web:demo' : process.env.FIREBASE_APP_ID
  const storageBucket = emulator
    ? 'demo-noticelens.appspot.com'
    : process.env.FIREBASE_STORAGE_BUCKET
  const configured =
    projectId &&
    /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(projectId) &&
    appId &&
    /^1:\d+:web:[a-f0-9]+$/i.test(appId) &&
    (!storageBucket || /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(storageBucket)) &&
    apiKey &&
    apiKey !== process.env.GEMINI_API_KEY &&
    /^AIza[\w-]{35}$/.test(apiKey)
  return Response.json(
    emulator || configured
      ? {
          projectId,
          apiKey,
          appId,
          authDomain: projectId + '.firebaseapp.com',
          // Cached releases still expect the original Firebase popup domain.
          ...(!emulator && redirectDomain ? { redirectDomain } : {}),
          storageBucket,
          emulator,
        }
      : null,
    { headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } },
  )
}
