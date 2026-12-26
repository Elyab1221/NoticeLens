// Firebase OAuth helpers must be served on the app origin. An external
// rewrite can inherit upstream cache headers and forward browser cookies.
// Limit this route to the files used by Firebase's Google provider.
export const dynamic = 'force-dynamic'
const assets = new Set(['handler', 'handler.js', 'iframe', 'iframe.js', 'experiments.js'])
const headers = {
  'Cache-Control': 'private, no-store, max-age=0',
  'X-Frame-Options': 'SAMEORIGIN',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
}
async function serve(request: Request, context: { params: Promise<{ asset: string }> }) {
  const { asset } = await context.params
  const project = process.env.FIREBASE_PROJECT_ID
  const domain = process.env.FIREBASE_AUTH_DOMAIN
  const source = new URL(request.url)
  const error = (status: number) => new Response(null, { status, headers })
  if (
    !domain ||
    !project ||
    !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project) ||
    (process.env.VERCEL && source.host !== domain) ||
    !assets.has(asset)
  )
    return error(404)
  const post = request.method === 'POST'
  if (post && asset !== 'handler') return error(405)
  const target = new URL('https://' + project + '.firebaseapp.com/__/auth/' + asset)
  target.search = source.search
  try {
    const type = request.headers.get('content-type') || ''
    if (post && !/^application\/x-www-form-urlencoded\b/i.test(type)) return error(415)
    const form = post ? await request.arrayBuffer() : undefined
    if (form && form.byteLength > 65536) return error(413)
    const response = await fetch(target, {
      method: request.method,
      headers: post ? { 'Content-Type': type } : undefined,
      body: form,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    })
    const mime = response.headers.get('content-type') || ''
    if (!response.ok || !(asset.endsWith('.js') ? /javascript/i : /^text\/html/i).test(mime)) {
      await response.body?.cancel()
      return error(502)
    }
    return new Response(response.body, { headers: { ...headers, 'Content-Type': mime } })
  } catch {
    // Never include the provider response or callback URL in errors.
    return error(502)
  }
}
export { serve as GET, serve as POST }
