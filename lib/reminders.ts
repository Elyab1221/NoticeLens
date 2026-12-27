import { dateRole } from './date-role'
import { compact, locate } from './passage'
import {
  byDay,
  disputedGregorian,
  ethiopianEquivalent,
  readingFor,
  validatedDate,
  validGregorianDay,
} from './calendar-dates'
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
export type Deadline = {
  notice: Notice
  fact: Fact
  iso: string
  key: string
  rule?: AlertRule
  confirmedByUser?: boolean
  dateSource?: DateSelection['source']
}
export const ruleId = (key: string) => 'schedule/' + key
export function alertRule(date: Deadline, prefs: ReminderPreferences): AlertRule {
  const rule = date.rule ?? prefs
  return { ...rule, enabled: prefs.enabled && rule.enabled }
}
export type Reminder = (
  | (Deadline & { task?: never })
  | { task: import('./planner').Task; notice: import('./planner').Task; iso: string }
) & { offset: number; at: number; receipt: string }
export type DateSelection = { source: 'gregorian' | 'ethiopian' | 'custom'; iso: string }
export type Receipt = {
  id: string
  noticeId: string
  sent?: boolean
  dismissed?: boolean
  rule?: AlertRule
  confirmed?: { quote: string; iso: string; source?: DateSelection['source'] }
}

// Use the clock on the device for the day boundary, including when UTC is still yesterday.
export function localDay(now: Date) {
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-')
}

function closingPassage(f: Fact, notice: Notice) {
  if (
    f.kind !== 'date' ||
    !f.value ||
    !compact(f.quote).includes(compact(f.value)) ||
    f.quote.length > 800
  )
    return false
  const source = notice.pages[f.page - 1]
  if (!source || (source.ocr && (source.confidence ?? 0) < 65) || !locate(source, f.quote))
    return false
  const reading = readingFor(f)
  if (!reading) return false
  const q = f.quote
  if (
    /\b(no deadline|cancel(?:l)?ed|postponed|superseded|withdrawn|previous deadline|original deadline|deadline has passed|not due|no longer|provisional|unconfirmed|deadline (?:is |was )?not|opens? (?:on|by)|begins? (?:on|by)|starts? (?:on|by))\b|ተሰርዟል|ተራዝሟል/i.test(
      q,
    )
  )
    return false
  return dateRole(q, reading.original) === 'deadline'
}

// The wording, source match, OCR quality and calendar are checked here
// independently of a saved, passage-level evidence label.
export function isClosingDate(f: Fact, notice: Notice) {
  return !!f.iso && closingPassage(f, notice) && validatedDate(readingFor(f)) === f.iso
}

export function deadlineChoice(fact: Fact, notice: Notice) {
  if (!closingPassage(fact, notice)) return
  const iso = disputedGregorian(fact)
  if (!iso) return
  const span = locate(notice.pages[fact.page - 1], fact.quote)!
  const ethiopian = readingFor(fact)?.ethiopian
  const equivalent = ethiopian ? ethiopianEquivalent(ethiopian) : undefined
  return {
    id: ['confirmation', notice.id, fact.page, span.start].join('/'),
    notice,
    fact,
    iso,
    ethiopian,
    equivalent,
  }
}
export type DeadlineChoice = NonNullable<ReturnType<typeof deadlineChoice>>

export function validSelection(choice: DeadlineChoice, selected: DateSelection) {
  if (!validGregorianDay(selected.iso)) return false
  switch (selected.source) {
    case 'gregorian':
      return selected.iso === choice.iso
    case 'ethiopian':
      return selected.iso === choice.equivalent
    case 'custom':
      return true
    default:
      return false
  }
}

// Legacy receipts only authorized the displayed Gregorian value. Do not
// reinterpret an unmatched or edited receipt as a custom date.
export function selectedDate(choice: DeadlineChoice, receipt?: Receipt): DateSelection | undefined {
  const value = receipt?.confirmed
  if (
    !value ||
    receipt?.noticeId !== choice.notice.id ||
    receipt.id !== choice.id ||
    value.quote !== choice.fact.quote
  )
    return
  const selection = { source: value.source ?? 'gregorian', iso: value.iso }
  if (validSelection(choice, selection)) return selection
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
      if (fact.kind !== 'date') continue
      const verified = isClosingDate(fact, notice)
      const choice = verified || !receipts ? undefined : deadlineChoice(fact, notice)
      const accepted = choice && selectedDate(choice, receipts?.get(choice.id))
      const confirmedByUser = !!accepted
      const iso = verified ? fact.iso : accepted?.iso
      if (!iso || iso < today) continue
      const key = notice.id + '/' + iso
      const prior = dates.get(key)
      if (
        !prior ||
        (prior.confirmedByUser && verified) ||
        (!confirmedByUser && !readingFor(prior.fact)?.ethiopian && readingFor(fact)?.ethiopian)
      )
        dates.set(key, {
          notice,
          fact,
          iso,
          key,
          rule: receipts?.get(ruleId(key))?.rule,
          confirmedByUser,
          ...(accepted ? { dateSource: accepted.source } : {}),
        })
    }
  }
  return [...dates.values()].sort(byDay)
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
