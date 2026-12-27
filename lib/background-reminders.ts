import { db } from './database'
import { noticeAlarms, type Receipts, type Deadline, type ReminderPreferences } from './reminders'
import type { Language } from './types'

export type Alarm = { at: number; noticeId: string; receipt: string }
export type Delivery = {
  id: 'device'
  language: Language
  alarms: Alarm[]
  scheduled: number[]
  handle?: string
  endpointId?: string
  enabled?: boolean
}
export type SyncState = 'off' | 'syncing' | 'ready' | 'waiting' | 'error' | 'expired' | 'limit'

export function alarmPlan(
  dates: Deadline[],
  prefs: ReminderPreferences,
  now: number,
  receipts?: Receipts,
): Alarm[] {
  return noticeAlarms(dates, prefs, receipts)
    .filter(
      (r) =>
        r.at >= now - 3600000 &&
        !receipts?.get(r.receipt)?.dismissed &&
        !receipts?.get(r.receipt)?.sent,
    )
    .map(({ at, receipt, notice }) => ({ at, receipt, noticeId: notice.id }))
}

async function request(body: unknown) {
  const response = await fetch('/api/reminders', {
    method: 'POST',
    cache: 'no-store',
    headers: { 'content-type': 'application/json', 'x-noticelens': 'reminders' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25000),
  })
  if (!response.ok) throw Error('Schedule unavailable')
  return response.json()
}

export function expired(subscription: PushSubscription | null, now = Date.now()) {
  return (
    !subscription || (subscription.expirationTime != null && subscription.expirationTime <= now)
  )
}
// The browser owns the subscription. Keep only a fingerprint for rotation
// detection, so identical times are rescheduled when the address changes.
async function endpointId(endpoint: string) {
  const bytes = new TextEncoder().encode(endpoint)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('')
}
// Serialize schedule replacements, including across tabs. A late response must
// leave its cancellation handle available to the next replacement.
let tail: Promise<unknown> = Promise.resolve()
export function syncDelivery(
  enabled: boolean,
  alarms: Alarm[],
  language: Language,
  current: () => boolean,
): Promise<SyncState> {
  const sync = async (): Promise<SyncState> => {
    if (!current()) return 'off'
    const old = await db.delivery.get('device')
    if (!old && !enabled) return 'off'
    const plan: Delivery = {
      id: 'device',
      scheduled: old?.scheduled || [],
      handle: old?.handle,
      endpointId: old?.endpointId,
      enabled,
      alarms: enabled ? alarms : [],
      language,
    }
    // Apply offline edits locally before contacting any service. A delayed wake
    // cannot surface a removed deadline or an obsolete reminder time.
    await db.delivery.put(plan)
    if (!current()) return 'off'
    const now = Date.now()
    const future = [...new Set(plan.alarms.filter((a) => a.at > now).map((a) => a.at))]
    const times: number[] = []
    for (const at of future) {
      if (times.length === 366 || at > now + 2 * 366 * 86400000) break
      if (times.length && at - times[times.length - 1] < 60000) continue
      if (times.length >= 24 && at - times[times.length - 24] < 3600000) continue
      times.push(at)
    }
    const result = times.length < future.length ? 'limit' : 'ready'
    const previous = plan.scheduled.filter((t) => t > now)
    const handle = previous.length ? plan.handle : undefined
    const reg = await navigator.serviceWorker?.getRegistration()
    const subscription = await reg?.pushManager?.getSubscription()
    if (!current()) return 'off'
    // Disable local delivery and revoke the browser address even if the
    // signed server cancellation must wait for the next connection.
    if (!enabled) {
      try {
        await subscription?.unsubscribe()
      } catch {
        if (!navigator.onLine) return 'waiting'
        throw Error('Unable to unsubscribe')
      }
      if (handle) {
        if (!navigator.onLine) return 'waiting'
        await request({ action: 'cancel', handle })
      }
      await db.delivery.delete('device')
      return 'off'
    }
    if (!subscription || expired(subscription, now)) {
      if (handle && navigator.onLine) {
        await request({ action: 'cancel', handle })
        await db.delivery.update('device', {
          scheduled: [],
          handle: undefined,
          endpointId: undefined,
        })
      }
      return 'expired'
    }
    const address = await endpointId(subscription.endpoint)
    if (!current()) return 'off'
    if (!times.length) {
      if (handle) {
        if (!navigator.onLine) return 'waiting'
        await request({ action: 'cancel', handle })
      }
      await db.delivery.update('device', { scheduled: [], handle: undefined, endpointId: address })
      return result
    }
    if (handle && address === plan.endpointId && times.join() === previous.join()) return result
    if (!navigator.onLine) return 'waiting'
    const updated = await request({
      action: 'schedule',
      endpoint: subscription.endpoint,
      times,
      previous: handle,
    })
    if (typeof updated.handle !== 'string') throw Error('Missing schedule')
    await db.delivery.update('device', {
      scheduled: times,
      handle: updated.handle,
      endpointId: address,
    })
    return result
  }
  const perform = async (): Promise<SyncState> =>
    navigator.locks ? await navigator.locks.request('nl-delivery', sync) : sync()
  const next = tail.then(perform, perform)
  tail = next
  return next
}
