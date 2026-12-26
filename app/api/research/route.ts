import { loadPublicPage } from '@/lib/load-public-page'
import { publicPage, type PublicResult } from '@/lib/public-pages'

export const dynamic = 'force-dynamic'

// Coalesce simultaneous checks per fixed public page for a minute. Never hold
// user data, search queries, request objects or arbitrary URLs in this map.
const checks = new Map<string, { expires: number; data: Promise<PublicResult> }>()
const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams
  const id = query.get('page')
  if (query.size !== 1 || !id || !publicPage(id))
    return Response.json({ error: 'unknown' }, { status: 400, headers })
  const site = request.headers.get('sec-fetch-site')
  if (site && site !== 'same-origin' && site !== 'none')
    return Response.json({ error: 'forbidden' }, { status: 403, headers })
  let check = checks.get(id)
  if (!check || check.expires < Date.now()) {
    check = { expires: Date.now() + 60000, data: loadPublicPage(id) }
    checks.set(id, check)
  }
  try {
    return Response.json(await check.data, { headers })
  } catch {
    if (checks.get(id) === check) checks.delete(id)
    return Response.json({ error: 'unavailable' }, { status: 502, headers })
  }
}
