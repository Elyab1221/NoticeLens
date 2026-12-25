import { z } from 'zod'
import { sendNotification } from 'web-push'
import { createHmac, timingSafeEqual } from 'node:crypto'

const key = z.string().regex(/^[\w-]+$/)
const config = z.object({
  publicKey: key.length(87),
  privateKey: key.min(40).max(43),
  cancelKey: key.length(43),
  subject: z.string().url().startsWith('https://'),
})

export function pushConfig() {
  try {
    return config.parse(JSON.parse(process.env.NOTICELENS_PUSH || ''))
  } catch {
    return null
  }
}

// A subscription endpoint is supplied by the browser. Only send an empty Web Push
// request to known browser push services. Never treat an arbitrary URL as a destination.
export function validEndpoint(value: string) {
  try {
    const url = new URL(value)
    if (
      url.protocol !== 'https:' ||
      url.port ||
      url.username ||
      url.password ||
      url.hash ||
      url.href !== value ||
      url.pathname.length < 14
    )
      return false
    if (url.hostname === 'fcm.googleapis.com') return /^\/(?:fcm\/send|wp)\//.test(url.pathname)
    if (url.hostname === 'updates.push.services.mozilla.com')
      return url.pathname.startsWith('/wpush/')
    return /^(?:[a-z0-9-]+\.)+(?:push\.apple\.com|notify\.windows\.com)$/.test(url.hostname)
  } catch {
    return false
  }
}
const handle = z.string().regex(/^[\w-]{8,120}\.[\w-]{43}$/)

// Empty pushes carry no text. Browser-supplied encryption keys are unnecessary.
export async function sendWake(endpoint: string, send = sendNotification) {
  const config = pushConfig()
  if (!config || !validEndpoint(endpoint)) return false
  const { subject, publicKey, privateKey } = config
  try {
    await send({ endpoint, keys: { p256dh: '', auth: '' } }, null, {
      vapidDetails: { subject, publicKey, privateKey },
      TTL: 3600,
      timeout: 10000,
      topic: 'noticelens-deadlines',
    })
    return true
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode
    if (status === 410 || status === 404) return false
    // Do not log or propagate an exception that may contain the private endpoint.
    throw Error('Push delivery unavailable')
  }
}

export const PushRequest = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('cancel'), handle }),
  z.strictObject({
    action: z.literal('schedule'),
    endpoint: z.string().max(2048).refine(validEndpoint),
    times: z.array(z.number().int().positive()).min(1).max(366),
    previous: handle.optional(),
  }),
])
export function validTimes(times: number[], now: number) {
  return times.every(
    (ms, i) =>
      ms > now &&
      ms <= now + 2 * 366 * 86400000 &&
      (!i || ms - times[i - 1] >= 60000) &&
      (i < 24 || ms - times[i - 24] >= 3600000),
  )
}

// Each browser receives only a capability to cancel its own schedule.
export function signRun(id: string, secret: string) {
  return (
    id +
    '.' +
    createHmac('sha256', secret)
      .update('reminder:' + id)
      .digest('base64url')
  )
}
export function verifyRun(value: string, secret: string) {
  if (!handle.safeParse(value).success) return null
  const id = value.split('.')[0]
  return timingSafeEqual(Buffer.from(value), Buffer.from(signRun(id, secret))) ? id : null
}
