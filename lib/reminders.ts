import { compact } from './analysis'
import { readingFor, validatedDate } from './calendar-dates'
import type { Fact, Notice, T } from './types'

export type ReminderPreferences = {
  enabled: boolean
  days: number[]
  time: string
  browser: boolean
  background: boolean
}
export const defaultReminders: ReminderPreferences = {
  enabled: true,
  days: [3, 1, 0],
  time: '09:00',
  browser: false,
  background: false,
}

export function reminderPreferences(raw: string): ReminderPreferences {
  try {
    const data = JSON.parse(raw)
    const days = [...new Set<number>(Array.isArray(data.days) ? data.days : [])]
      .filter((n) => Number.isInteger(n) && n >= 0 && n <= 365)
      .sort((a, b) => b - a)
    return {
      enabled: data.enabled !== false,
      days: days.length ? days : defaultReminders.days,
      time:
        typeof data.time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(data.time)
          ? data.time
          : defaultReminders.time,
      browser: data.browser === true,
      background: data.enabled !== false && data.browser === true && data.background === true,
    }
  } catch {
    return defaultReminders
  }
}

export type AlertRule = Pick<ReminderPreferences, 'enabled' | 'days' | 'time'>
export type Deadline = { notice: Notice; fact: Fact; iso: string; key: string; rule?: AlertRule }
export const ruleId = (key: string) => 'schedule/' + key
export function alertRule(date: Deadline, prefs: ReminderPreferences): AlertRule {
  const rule = date.rule ?? prefs
  return { ...rule, enabled: prefs.enabled && rule.enabled }
}
export type Reminder = (
  | (Deadline & { task?: never })
  | { task: import('./planner').Task; notice: import('./planner').Task; iso: string }
) & { offset: number; at: number; receipt: string }
export type Receipt = {
  id: string
  noticeId: string
  sent?: boolean
  dismissed?: boolean
  rule?: AlertRule
}

// Use the clock on the device for the day boundary, including when UTC is still yesterday.
export function localDay(now: Date) {
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-')
}

export function isClosingDate(f: Fact) {
  if (f.kind !== 'date' || !f.iso || !f.quote.includes(f.value)) return false
  const reading = readingFor(f)
  if (!reading || validatedDate(reading) !== f.iso || (f.uncertain && reading.status !== 'paired'))
    return false
  const q = f.quote
  if (
    /\b(no deadline|cancel(?:l)?ed|postponed|superseded|withdrawn|previous deadline|original deadline|deadline has passed|not due|no longer|provisional|unconfirmed|deadline (?:is |was )?not|opens? (?:on|by)|begins? (?:on|by)|starts? (?:on|by))\b|ተሰርዟል|ተራዝሟል/i.test(
      q,
    )
  )
    return false
  if (
    /\b(deadline|closing date|last (?:date|day)|cut[- ]?off|due (?:date|on|by|at)|closes?|no later than)\b|\bdue\s*[:–-]?\s*(?=\d|[A-Z][a-z]{2,8} \d)|ቀነ\s*ገደ[ብቡ]|የመጨረሻ|እስከ|ይዘጋል/i.test(
      q,
    )
  )
    return true
  return (
    /\b(apply|submit(?:ted)?|send|upload|return|deliver(?:ed)?|received?|register|complete(?:d)?|pay|file|enrol[l]?|provide|applications?|registration|accept(?:ed)?)\b/i.test(
      q,
    ) && /\b(?:by|before|until|no later than)\b/i.test(q.split(reading.original)[0])
  )
}

export function deadlinesFor(
  items: Notice[],
  today: string,
  receipts?: Map<string, Receipt> | null,
) {
  const dates = new Map<string, Deadline>()
  for (const notice of items) {
    if (notice.id === 'example') continue
    for (const fact of notice.facts) {
      const iso = fact.iso
      if (!iso || iso < today || !isClosingDate(fact)) continue
      const source = notice.pages[fact.page - 1]
      if (
        !source ||
        (source.ocr && (source.confidence ?? 0) < 65) ||
        !compact(source.text).includes(compact(fact.quote))
      )
        continue
      const key = notice.id + '/' + iso
      if (!dates.has(key))
        dates.set(key, { notice, fact, iso, key, rule: receipts?.get(ruleId(key))?.rule })
    }
  }
  return [...dates.values()].sort((a, b) => a.iso.localeCompare(b.iso))
}

// Calendar arithmetic keeps the same local time across changes in daylight saving.
// The time is a reminder preference. It is never presented as the submission cutoff.
export function reminderTime(iso: string, days: number, time: string) {
  const [y, m, d] = iso.split('-').map(Number)
  const [h, min] = time.split(':').map(Number)
  return new Date(y, m - 1, d - days, h, min).getTime()
}

export function schedule(dates: Deadline[], prefs: ReminderPreferences, now: number) {
  const due: Reminder[] = []
  const next: Reminder[] = []
  if (prefs.enabled) {
    for (const date of dates) {
      let latest: Reminder | undefined
      const rule = alertRule(date, prefs)
      if (!rule.enabled) continue
      for (const offset of rule.days) {
        const at = reminderTime(date.iso, offset, rule.time)
        const reminder = { ...date, offset, at, receipt: date.key + '/' + offset }
        if (at > now) {
          next.push(reminder)
          break
        }
        latest = reminder
      }
      // On returning after a gap, catch up just once per deadline.
      if (latest) due.push(latest)
    }
  }
  return { due, next: next.sort((a, b) => a.at - b.at) }
}

export function dueLabel(iso: string, today: string, t: T) {
  const days = Math.round((Date.parse(iso) - Date.parse(today)) / 86400000)
  if (days < 0) return t('Overdue', 'ቀነ ገደቡ አልፏል')
  if (days === 0) return t('Due today', 'ዛሬ ያበቃል')
  if (days === 1) return t('Due tomorrow', 'ነገ ያበቃል')
  return t('Due in ' + days + ' days', 'በ' + days + ' ቀናት ውስጥ ያበቃል')
}
