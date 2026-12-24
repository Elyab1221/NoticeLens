import { start, getRun } from 'workflow/api'
import { deliverReminders } from '@/workflows/reminders'
import { pushConfig, PushRequest, signRun, validTimes, verifyRun } from '@/lib/push-server'

export const runtime = 'nodejs'
export const maxDuration = 30
const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
const visits = new Map<string, { until: number; count: number }>()
function canSchedule(req: Request) {
  const id = req.headers.get('x-vercel-forwarded-for') || 'local'
  const now = Date.now()
  for (const [key, visit] of visits) if (visit.until <= now) visits.delete(key)
  const bucket = visits.get(id)
  if (bucket) return ++bucket.count <= 12
  if (visits.size >= 500) return false
  visits.set(id, { count: 1, until: now + 60000 })
  return true
}

export function GET() {
  return reply({ publicKey: pushConfig()?.publicKey || null })
}

async function cancel(id: string) {
  const run = getRun(id)
  const status = await run.status
  if (status === 'pending' || status === 'running') await run.cancel()
}

export async function POST(req: Request) {
  const host = req.headers.get('host')
  const origin = req.headers.get('origin')
  if (
    !host ||
    !origin ||
    !['https://' + host, 'http://' + host].includes(origin) ||
    req.headers.get('x-noticelens') !== 'reminders' ||
    !req.headers.get('content-type')?.startsWith('application/json')
  )
    return reply({ error: 'origin' }, 403)
  const length = Number(req.headers.get('content-length'))
  if (!length || length > 10000) return reply({ error: 'size' }, 413)
  const parsed = PushRequest.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return reply({ error: 'input' }, 400)
  const data = parsed.data
  if (data.action === 'schedule' && !validTimes(data.times, Date.now()))
    return reply({ error: 'times' }, 400)
  const config = pushConfig()
  if (!config) return reply({ error: 'unavailable' }, 503)
  const previous = data.action === 'cancel' ? data.handle : data.previous
  const id = previous && verifyRun(previous, config.cancelKey)
  if (previous && !id) return reply({ error: 'invalid' }, 403)
  if (!canSchedule(req)) return reply({ error: 'limit' }, 429)
  try {
    if (id) await cancel(id)
    if (data.action === 'cancel') return reply({ ok: true })
    const run = await start(deliverReminders, [data.endpoint, data.times])
    return reply({ handle: signRun(run.runId, config.cancelKey) })
  } catch {
    return reply({ error: 'schedule' }, 503)
  }
}
