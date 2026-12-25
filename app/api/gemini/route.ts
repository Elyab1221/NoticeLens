import { validKeyFormat } from '@/lib/ai/key'
import { Gemini, providerError } from '@/lib/ai/provider'
import { Input } from '@/lib/ai/schemas'
export const runtime = 'nodejs'
export const maxDuration = 60
const respond = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  })
const buckets = new Map<string, { count: number; until: number }>()
function allowed(req: Request) {
  const id = req.headers.get('x-vercel-forwarded-for') || 'local'
  const time = Date.now()
  for (const [key, b] of buckets) if (b.until <= time) buckets.delete(key)
  if (!buckets.has(id)) {
    if (buckets.size >= 500) return false
    buckets.set(id, { count: 0, until: time + 60000 })
  }
  return ++buckets.get(id)!.count <= 12
}
export async function GET() {
  return respond({
    configured: !!process.env.GEMINI_API_KEY,
    model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  })
}
export async function POST(req: Request) {
  const origin = req.headers.get('origin')
  const host = req.headers.get('host')
  if (
    !host ||
    !origin ||
    ![`https://${host}`, `http://${host}`].includes(origin) ||
    req.headers.get('x-noticelens') !== 'consent' ||
    !req.headers.get('content-type')?.startsWith('application/json')
  )
    return respond({ error: 'origin' }, 403)
  const length = Number(req.headers.get('content-length'))
  if (!length || length > 650000) return respond({ error: 'size' }, 413)
  const parsed = Input.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return respond({ error: 'input' }, 400)
  const key = req.headers.get('x-session-key') ?? process.env.GEMINI_API_KEY
  if (!key) return respond({ error: 'missing' }, 400)
  if (!validKeyFormat(key)) return respond({ error: 'key_format' }, 400)
  if (!allowed(req)) return respond({ error: 'quota' }, 429)
  try {
    const client = new Gemini(key)
    const data = parsed.data
    switch (data.action) {
      case 'test':
        return respond({ ok: await client.testConnection(), ...client.getCapabilities() })
      case 'analyze':
        return respond(await client.analyzeDocument(data.pages, data.language))
      case 'translate':
        return respond(await client.translateText(data.text, data.target))
      case 'ask':
        return respond(await client.answerQuestion(data.pages, data.question, data.language))
    }
  } catch (err) {
    const [error, status] = providerError(err)
    return respond({ error }, status)
  }
}
