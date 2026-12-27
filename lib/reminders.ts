import { dateRole, eventType, type DateRole } from './date-role'
import { localDay, readClock, validTime, type SourceClock } from './event-time'
export { localDay } from './event-time'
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
        typeof data.time === 'string' && validTime(data.time) ? data.time : defaultReminders.time,
      browser: data.browser === true,
      background: data.enabled !== false && data.browser === true && data.background === true,
    }
  } catch {
    return defaultReminders
  }
}

export type AlertRule = Pick<ReminderPreferences, 'enabled' | 'days' | 'time'> & {
  followSource?: boolean
}
export type Deadline = {
  notice: Notice
  fact: Fact
  iso: string
  key: string
  role: DateRole
  sourceIso: string
  clock?: SourceClock
  completed?: boolean
  related: Fact[]
  rule?: AlertRule
  confirmedByUser?: boolean
  dateSource?: DateSelection['source']
}
export const ruleId = (key: string) => 'schedule/' + key
// Plain closing dates retain their existing automatic schedule. Other events
// only join the queue after an explicit opt-in on their own date card.
export function eventRule(date: Deadline, prefs: ReminderPreferences): AlertRule {
  const rule = date.rule ?? {
    days: prefs.days,
    time: prefs.time,
    enabled: date.role === 'deadline',
  }
  const followSource = !!date.clock && (!date.rule || !!rule.followSource)
  return { ...rule, time: followSource ? date.clock!.time : rule.time, followSource }
}
export function alertRule(date: Deadline, prefs: ReminderPreferences): AlertRule {
  const rule = eventRule(date, prefs)
  return { ...rule, enabled: prefs.enabled && !date.completed && rule.enabled }
}
export function eventAlertAt(date: Deadline, offset: number, rule: AlertRule) {
  if (offset === 0 && rule.followSource && date.clock) return date.clock.at
  return reminderTime(date.iso, offset, rule.time)
}
export type Reminder = (
  | (Deadline & { task?: never })
  | { task: import('./planner').Task; notice: import('./planner').Task; iso: string }
) & { offset: number; at: number; receipt: string; snoozed?: boolean; originalAt?: number }
export type DateSelection = {
  source: 'gregorian' | 'ethiopian' | 'custom'
  iso: string
  time?: string
}
export type Receipt = {
  id: string
  noticeId: string
  sent?: boolean
  dismissed?: boolean
  snoozedUntil?: number
  completed?: boolean
  priorDone?: string
  actionId?: string
  rule?: AlertRule
  confirmed?: { quote: string; iso: string; source?: DateSelection['source']; time?: string }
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
  return (
    !!f.iso &&
    !/\b(might|may be|possibly|if available|not confirmed|subject to change|do not|must not|unless|except|estimated|extended from)\b|ሊሆን/i.test(
      f.quote,
    ) &&
    closingPassage(f, notice) &&
    validatedDate(readingFor(f)) === f.iso
  )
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
export type DeadlineChoice = NonNullable<ReturnType<typeof deadlineChoice>> & {
  review?: boolean
  needsTime?: boolean
}

function actionable(fact: Fact, notice: Notice) {
  if (fact.kind !== 'date' || !fact.value || fact.quote.length > 800) return
  const reading = readingFor(fact)
  const page = notice.pages[fact.page - 1]
  if (!reading || !page) return
  const span = locate(page, fact.quote)
  if (
    !span ||
    /\b(?:no deadline|cancel(?:l)?ed|postponed|superseded|withdrawn|previous deadline|original deadline|deadline has passed|not due|no longer|deadline (?:is |was )?not|do not|must not)\b|ተሰርዟል|ተራዝሟል/i.test(
      fact.quote,
    )
  )
    return
  const role = dateRole(fact.quote, reading.original)
  if (role === 'age' || role === 'published' || role === 'eligibility' || role === 'other') return
  const valid = validatedDate(reading)
  const verified =
    role === 'deadline'
      ? isClosingDate(fact, notice)
      : !!valid &&
        valid === fact.iso &&
        !fact.uncertain &&
        (!page.ocr || (page.confidence ?? 0) >= 65)
  const conflict = verified ? undefined : deadlineChoice(fact, notice)
  const iso = conflict?.iso ?? reading.iso ?? ''
  const clock = readClock(fact.quote, iso)
  const needsTime = clock === 'review'
  const choice: DeadlineChoice | undefined =
    verified && !needsTime
      ? undefined
      : {
          ...(conflict ?? {
            id: [
              'review',
              notice.id,
              fact.page,
              span.start,
              fact.quote.indexOf(reading.original),
            ].join('/'),
            notice,
            fact,
            iso,
            ethiopian: reading.ethiopian,
            equivalent: reading.ethiopian ? ethiopianEquivalent(reading.ethiopian) : undefined,
            review: true,
          }),
          needsTime,
        }
  return { role, choice, iso, clock }
}
export function reviewChoice(fact: Fact, notice: Notice) {
  return actionable(fact, notice)?.choice
}

export function validSelection(choice: DeadlineChoice, selected: DateSelection) {
  if (
    !validGregorianDay(selected.iso) ||
    (choice.needsTime
      ? !validTime(selected.time || '') || readClock(selected.time || '', selected.iso) === 'review'
      : selected.time !== undefined)
  )
    return false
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
  const selection = {
    source: value.source ?? 'gregorian',
    iso: value.iso,
    ...(value.time ? { time: value.time } : {}),
  }
  if (validSelection(choice, selection)) return selection
}

export type Receipts = ReadonlyMap<string, Receipt> | null
export const doneId = (key: string) => 'completed/' + key

// Keep legacy keys on the first closing date for each source day. Source
// time, not the viewer's timezone, disambiguates events on the same day.
export function datesForNotice(notice: Notice, today: string, receipts?: Receipts) {
  if (notice.id === 'example') return []
  const dates = new Map<string, Deadline>()
  const first = new Set<string>()
  // A repeated instruction often leaves the clock out. Group these
  // references first so a second default-time alarm cannot be invented.
  const candidates = notice.facts.flatMap((fact) => {
    const info = actionable(fact, notice)
    if (!info) return []
    const { choice, role } = info
    const accepted = choice && selectedDate(choice, receipts?.get(choice.id))
    const sourceIso = accepted?.iso || info.iso
    if (!sourceIso || (choice && !accepted)) return []
    const clock = accepted?.time
      ? readClock(accepted.time, sourceIso)
      : accepted && sourceIso !== info.iso
        ? readClock(fact.quote, sourceIso)
        : info.clock
    if (clock === 'review') return []
    const subject = eventType(role, fact.quote) + '-' + sourceIso
    return [{ role, clock, subject, sourceIso, accepted, fact }]
  })
  const timed = new Set(candidates.filter((c) => c.clock).map((c) => c.subject))
  for (const { role, clock, subject, sourceIso, accepted, fact } of candidates) {
    if (!clock && timed.has(subject)) continue
    const iso = clock?.day ?? sourceIso
    const token = clock?.zone ? String(clock.at) : clock?.time.replace(':', '') || 'day'
    const group = subject + '-' + token
    const prior = dates.get(group)
    if (prior) {
      prior.related.push(fact)
      if (
        (prior.confirmedByUser && !accepted) ||
        (!accepted && !readingFor(prior.fact)?.ethiopian && readingFor(fact)?.ethiopian)
      ) {
        prior.fact = fact
        prior.confirmedByUser = !!accepted
        prior.dateSource = undefined
      }
      continue
    }
    const legacy = role === 'deadline' && !first.has(sourceIso)
    if (legacy) first.add(sourceIso)
    const key = notice.id + '/' + (legacy ? sourceIso : 'event-' + group)
    dates.set(group, {
      notice,
      fact,
      iso,
      sourceIso,
      role,
      key,
      clock,
      related: [fact],
      rule: receipts?.get(ruleId(key))?.rule,
      completed: receipts?.get(doneId(key))?.completed,
      confirmedByUser: !!accepted,
      ...(accepted ? { dateSource: accepted.source } : {}),
    })
  }
  const snoozed = new Set<string>()
  if (receipts)
    for (const r of receipts.values()) {
      if (
        r.noticeId === notice.id &&
        r.snoozedUntil &&
        !r.dismissed &&
        localDay(new Date(r.snoozedUntil)) >= today
      )
        snoozed.add(r.id.slice(0, r.id.lastIndexOf('/')))
    }
  return [...dates.values()].filter((d) => d.iso >= today || snoozed.has(d.key)).sort(byDay)
}

export function deadlinesFor(items: Notice[], today: string, receipts?: Receipts) {
  return [...new Map(items.map((n) => [n.id, n])).values()]
    .flatMap((n) => datesForNotice(n, today, receipts))
    .filter((d) => d.role === 'deadline' || d.rule?.enabled)
    .sort(byDay)
}

// Calendar arithmetic keeps the same local time across changes in daylight saving.
export function reminderTime(iso: string, days: number, time: string) {
  const [y, m, d] = iso.split('-').map(Number)
  const [h, min] = time.split(':').map(Number)
  return new Date(y, m - 1, d - days, h, min).getTime()
}

export function adjustAlarm(r: Reminder, receipts?: Receipts): Reminder {
  const until = receipts?.get(r.receipt)?.snoozedUntil
  return until ? { ...r, at: until, originalAt: r.at, snoozed: true } : r
}

// Only one delivery for identical pre-existing uploads. Keep their notice
// records, per-notice choices and receipt IDs intact.
export function eventIdentity(d: Deadline) {
  return (d.notice.fingerprint || d.notice.id) + d.key.slice(d.notice.id.length)
}
export function noticeAlarms(dates: Deadline[], prefs: ReminderPreferences, receipts?: Receipts) {
  const alarms = new Map<string, Reminder>()
  const done = new Set(dates.filter((d) => d.completed).map(eventIdentity))
  for (const date of dates) {
    const rule = alertRule(date, prefs)
    if (!rule.enabled || done.has(eventIdentity(date))) continue
    for (const offset of rule.days) {
      const at = eventAlertAt(date, offset, rule)
      const receipt = date.key + '/' + offset
      const event = adjustAlarm({ ...date, offset, at, receipt }, receipts)
      const identity = eventIdentity(date) + ':' + at
      const existing = alarms.get(identity)
      if (!existing || (!receipts?.has(existing.receipt) && receipts?.has(receipt)))
        alarms.set(identity, event)
    }
  }
  return [...alarms.values()].sort((a, b) => a.at - b.at)
}

export function schedule(
  dates: Deadline[],
  prefs: ReminderPreferences,
  now: number,
  receipts?: Receipts,
) {
  const due = new Map<string, Reminder>()
  const next = new Map<string, Reminder>()
  for (const event of noticeAlarms(dates, prefs, receipts)) {
    if (event.task) continue
    const { at, receipt } = event
    const key = eventIdentity(event)
    if (at <= now) due.set(key, event)
    else if (!next.has(key) && !receipts?.get(receipt)?.dismissed) next.set(key, event)
  }
  // Catch up once, without reviving previous offsets after dismissing or
  // snoozing a newer alert.
  const active = [...due.values()].filter((r) => {
    const following = !r.task ? next.get(eventIdentity(r)) : undefined
    return (
      !receipts?.get(r.receipt)?.dismissed &&
      !(following?.snoozed && (following.originalAt ?? 0) >= r.at)
    )
  })
  return { due: active, next: [...next.values()] }
}

export function dueLabel(iso: string, today: string, t: T) {
  const days = Math.round((Date.parse(iso) - Date.parse(today)) / 86400000)
  if (days < 0) return t('Overdue', 'ቀነ ገደቡ አልፏል')
  if (days === 0) return t('Due today', 'ዛሬ ያበቃል')
  if (days === 1) return t('Due tomorrow', 'ነገ ያበቃል')
  return t('Due in ' + days + ' days', 'በ' + days + ' ቀናት ውስጥ ያበቃል')
}
