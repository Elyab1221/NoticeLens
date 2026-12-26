import { db } from './database'
import { alertRule, reminderTime, type Deadline, type ReminderPreferences } from './reminders'
import type { Language } from './types'

export type Alarm = { at: number; noticeId: string; receipt: string }
export type Delivery = {
  id: 'device'
  language: Language
  alarms: Alarm[]
  scheduled: number[]
  handle?: string
}
export type SyncState = 'off' | 'syncing' | 'ready' | 'waiting' | 'error' | 'expired' | 'limit'

export function alarmPlan(dates: Deadline[], prefs: ReminderPreferences, now: number) {
  const alarms: Alarm[] = []
  for (const date of dates) {
    const rule = alertRule(date, prefs)
    if (!rule.enabled) continue
    for (const offset of rule.days) {
      const at = reminderTime(date.iso, offset, rule.time)
      if (at >= now - 3600000)
        alarms.push({ at, noticeId: date.notice.id, receipt: date.key + '/' + offset })
    }
  }
  return alarms.sort((a, b) => a.at - b.at)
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
      if (times.length >= 24 && at - times[times.length - 24] < 3600000) continue
      times.push(at)
    }
    const result = times.length < future.length ? 'limit' : 'ready'
    const previous = plan.scheduled.filter((t) => t > now)
    const handle = previous.length ? plan.handle : undefined
    if (!enabled || !times.length) {
      if (handle) {
        if (!navigator.onLine) return 'waiting'
        await request({ action: 'cancel', handle })
      }
      if (!enabled) {
        const registration = await navigator.serviceWorker?.getRegistration()
        const subscription = await registration?.pushManager?.getSubscription()
        await subscription?.unsubscribe()
        await db.delivery.delete('device')
        return 'off'
      }
      await db.delivery.put({ ...plan, scheduled: [], handle: undefined })
      return result
    }
    if (!navigator.onLine) return times.join() === previous.join() ? result : 'waiting'
    const reg = await navigator.serviceWorker?.getRegistration()
    const subscription = await reg?.pushManager?.getSubscription()
    if (!subscription) return 'expired'
    if (handle && times.join() === previous.join()) return result
    if (!current()) return 'off'
    const updated = await request({
      action: 'schedule',
      endpoint: subscription.endpoint,
      times,
      previous: handle,
    })
    if (typeof updated.handle !== 'string') throw Error('Missing schedule')
    await db.delivery.put({ ...plan, scheduled: times, handle: updated.handle })
    return result
  }
  const perform = async (): Promise<SyncState> =>
    navigator.locks ? await navigator.locks.request('nl-delivery', sync) : sync()
  const next = tail.then(perform, perform)
  tail = next
  return next
}
