import { clockExpressions, readClock } from './event-time'
import { compact } from './analysis'
import { readDates, validatedDate, normalizeDate } from './calendar-dates'
import { adjustAlarm, localDay, reminderTime, type Receipts, type Reminder } from './reminders'
import type { T } from './types'

export const frequencies = ['once', 'daily', 'weekly', 'monthly', 'yearly'] as const
export type Frequency = (typeof frequencies)[number]
export type TaskFields = {
  title: string
  date: string
  time: string
  repeat: Frequency
  lead: number
  dateSource?: string
}
export type Task = TaskFields & { id: string; doneThrough?: string; updated: number }
export function frequencyName(value: Frequency, t: T) {
  return {
    once: t('Once', 'አንድ ጊዜ'),
    daily: t('Daily', 'በየቀኑ'),
    weekly: t('Weekly', 'በየሳምንቱ'),
    monthly: t('Monthly', 'በየወሩ'),
    yearly: t('Yearly', 'በየዓመቱ'),
  }[value]
}

export function alertChoices(t: T) {
  return [
    [0, t('At the due time', 'በተወሰነው ሰዓት')],
    [15, t('15 minutes before', 'ከ15 ደቂቃ በፊት')],
    [60, t('1 hour before', 'ከ1 ሰዓት በፊት')],
    [180, t('3 hours before', 'ከ3 ሰዓት በፊት')],
    [1440, t('1 day before', 'ከ1 ቀን በፊት')],
    [4320, t('3 days before', 'ከ3 ቀናት በፊት')],
    [10080, t('1 week before', 'ከ1 ሳምንት በፊት')],
    [20160, t('2 weeks before', 'ከ2 ሳምንት በፊት')],
  ] as const
}
export const maxLead = { once: 20160, daily: 180, weekly: 4320, monthly: 20160, yearly: 20160 }

// Compute from the original anchor, so February never shifts March's billing date.
export function occurrence(task: TaskFields, n: number) {
  const [year, month, day] = task.date.split('-').map(Number)
  if (task.repeat === 'once') return n === 0 ? task.date : ''
  if (task.repeat === 'daily' || task.repeat === 'weekly')
    return localDay(new Date(year, month - 1, day + n * (task.repeat === 'daily' ? 1 : 7), 12))
  const target = month - 1 + n * (task.repeat === 'monthly' ? 1 : 12)
  const last = new Date(year, target + 1, 0).getDate()
  return localDay(new Date(year, target, Math.min(day, last), 12))
}
export function nextIndex(task: Task, today: string) {
  if (task.repeat === 'once') return task.doneThrough ? 1 : 0
  const start = task.doneThrough && task.doneThrough >= today ? task.doneThrough : today
  const days = (Date.parse(start) - Date.parse(task.date)) / 86400000
  const months =
    (Number(start.slice(0, 4)) - Number(task.date.slice(0, 4))) * 12 +
    Number(start.slice(5, 7)) -
    Number(task.date.slice(5, 7))
  const index = Math.max(
    0,
    Math.floor(
      task.repeat === 'daily'
        ? days
        : task.repeat === 'weekly'
          ? days / 7
          : task.repeat === 'monthly'
            ? months
            : months / 12,
    ),
  )
  const iso = occurrence(task, index)
  return iso < start || iso === task.doneThrough ? index + 1 : index
}
export function nextDue(task: Task, today: string) {
  return occurrence(task, nextIndex(task, today))
}
export function alertAt(iso: string, time: string, minutes: number) {
  return minutes >= 1440
    ? reminderTime(iso, minutes / 1440, time)
    : reminderTime(iso, 0, time) - minutes * 60000
}
function taskEvents(task: Task, iso: string): Reminder[] {
  if (!iso) return []
  return (task.lead ? [task.lead, 0] : [0])
    .map((offset) => ({
      task,
      notice: task,
      iso,
      offset,
      at: alertAt(iso, task.time, offset),
      receipt: [task.id, iso, task.time, offset].join('/'),
    }))
    .filter((r) => !r.offset || r.at >= task.updated)
}
function plannedEvents(task: Task, iso: string, receipts?: Receipts) {
  return taskEvents(task, iso)
    .map((r) => adjustAlarm(r, receipts))
    .sort((a, b) => a.at - b.at)
}
function firstIndex(task: Task, today: string, receipts?: Receipts) {
  const index = nextIndex(task, today)
  if (index && task.repeat !== 'once' && receipts) {
    const previous = occurrence(task, index - 1)
    if (
      (!task.doneThrough || previous > task.doneThrough) &&
      plannedEvents(task, previous, receipts).some(
        (r) =>
          r.snoozed && localDay(new Date(r.at)) >= today && !receipts.get(r.receipt)?.dismissed,
      )
    )
      return index - 1
  }
  return index
}
export function taskSchedule(tasks: Task[], now: number, receipts?: Receipts) {
  const today = localDay(new Date(now))
  const due: Reminder[] = [],
    next: Reminder[] = []
  for (const task of tasks) {
    const index = firstIndex(task, today, receipts)
    const events = plannedEvents(task, occurrence(task, index), receipts)
    const current = events.filter((r) => r.at <= now).at(-1)
    const visible = (r: Reminder) => !receipts?.get(r.receipt)?.dismissed
    if (
      current &&
      visible(current) &&
      !events.some((r) => r.snoozed && r.at > now && (r.originalAt ?? 0) >= current.at)
    )
      due.push(current)
    let upcoming = events.find((r) => r.at > now && visible(r))
    if (!upcoming && task.repeat !== 'once') {
      // Skip dismissed occurrences, but do not advance completion.
      for (let i = index + 1; i <= index + 367 && !upcoming; i++) {
        upcoming = plannedEvents(task, occurrence(task, i), receipts).find(visible)
      }
    }
    if (upcoming) next.push(upcoming)
  }
  return { due, next }
}
export function taskAlarms(tasks: Task[], now: number, receipts?: Receipts) {
  const today = localDay(new Date(now))
  const alarms = []
  for (const task of tasks) {
    const first = firstIndex(task, today, receipts)
    for (let i = first; i < first + 367; i++) {
      const iso = occurrence(task, i)
      if (!iso) break
      const events = plannedEvents(task, iso, receipts)
      if (events[0].at > now + 732 * 86400000) break
      for (const { at, receipt } of events)
        if (
          at >= now - 3600000 &&
          !receipts?.get(receipt)?.dismissed &&
          !receipts?.get(receipt)?.sent
        )
          alarms.push({ at, receipt, noticeId: task.id })
    }
  }
  return alarms
}

const dateLabel =
  /(?:\b(?:(?:application|submission|registration|payment)\s+)?(?:deadline|closing date|due date)|ቀነ\s*ገደ[ብቡ])(?:\s+(?:is|on|by))?\s*[:፡–—-]?\s*[([]?\s*$/i
const chatTime =
  /^(?:\d{1,2}[./-]\d{1,2}[./-]\d{2,4},?\s+)?\d{1,2}:\d{2}(?::\d{2})?(?:\s?[ap]m)?(?:,?\s+\d{1,2}[./-]\d{1,2}[./-]\d{2,4})?$/i

const weekdayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const amWeekdays = ['እሁድ', 'ሰኞ', 'ማክሰኞ', 'ረቡዕ', 'ሐሙስ', 'ዓርብ', 'ቅዳሜ']
const dayWords =
  /(?<![\p{L}\p{N}])(?:(?:(every|next|on)\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)|(?:በየ|በ|የሚቀጥለው\s+)?(እሁድ|ሰኞ|ማክሰኞ|ረቡ[ዕእ]|[ሐሃሀ]ሙስ|[ዓአ]ርብ|ቅዳሜ)|today|tomorrow|ዛሬ|ነገ)(?![\p{L}\p{N}])/giu
type DatePart = { start: number; end: number; date: string; time: string }
const dayFrom = (now: Date, delta: number) =>
  localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + delta, 12))

function explicitDay(raw: string, now: Date) {
  const d = readDates(raw)[0]
  const exact = validatedDate(d)
  if (exact) return exact
  if (d?.status !== 'ambiguous' || d.ethiopian || !/[a-z]/i.test(raw) || /\d{4}/.test(raw))
    return ''
  const current = normalizeDate(raw + ' ' + now.getFullYear(), raw)
  return current && current >= localDay(now)
    ? current
    : normalizeDate(raw + ' ' + (now.getFullYear() + 1), raw) || ''
}

// Work from character spans so that each clock stays with the date it
// qualifies. The editable title is derived separately from the same spans.
function dateParts(text: string, now: Date) {
  const dates = readDates(text)
  const parts: DatePart[] = []
  let cursor = 0
  for (const d of dates) {
    const start = text.indexOf(d.original, cursor)
    if (start < 0) continue
    cursor = start + d.original.length
    const prev = parts.at(-1)
    if (
      prev &&
      d.status === 'range' &&
      /^\s*(?:to|until|through|[-–—]|እስከ)\s*$/i.test(text.slice(prev.end, start))
    ) {
      prev.end = cursor
      continue
    }
    parts.push({
      start,
      end: cursor,
      date: d.status === 'range' || d.status === 'tentative' ? '' : explicitDay(d.original, now),
      time: '',
    })
  }
  let weekly = false
  for (const match of text.matchAll(dayWords)) {
    const start = match.index,
      end = start + match[0].length
    if (parts.some((p) => start >= p.start && end <= p.end)) continue
    const [, modifier, english, am] = match
    const weekday = english
      ? weekdayNames.indexOf(english.toLowerCase())
      : am
        ? amWeekdays.indexOf(am.replace('አርብ', 'ዓርብ').replace('ረቡእ', 'ረቡዕ').replace(/^[ሀሃ]/, 'ሐ'))
        : -1
    const next = /^next$|የሚቀጥለው/i.test(modifier || match[0])
    weekly ||= /^every$|^በየ/i.test(modifier || match[0])
    // A matching weekday attached to an explicit date is a single date.
    const following = parts.find(
      (p) => p.start >= end && /^[\s,፣]*$/.test(text.slice(end, p.start)),
    )
    if (
      weekday >= 0 &&
      following?.date &&
      new Date(following.date + 'T12:00').getDay() === weekday
    ) {
      following.start = start
      continue
    }
    const delta =
      weekday < 0
        ? Number(/tomorrow|ነገ/i.test(match[0]))
        : (weekday - now.getDay() + 7) % 7 || (next ? 7 : 0)
    parts.push({ start, end, date: dayFrom(now, delta), time: '' })
  }
  const billingDay = text.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+of (?:each|every) month\b/i)
  if (billingDay) {
    const day = Number(billingDay[1])
    let date = ''
    for (let i = 0; i < 3 && day >= 1 && day <= 31; i++) {
      const value = new Date(now.getFullYear(), now.getMonth() + i, day, 12)
      if (value.getDate() === day && localDay(value) >= localDay(now)) {
        date = localDay(value)
        break
      }
    }
    parts.push({
      start: billingDay.index!,
      end: billingDay.index! + billingDay[0].length,
      date,
      time: '',
    })
  }
  parts.sort((a, b) => a.start - b.start)
  return { parts, weekly, billingDay }
}

// Strip only expressions that have already been captured for the draft.
// Work on the complete message before choosing a line or enforcing title size.
function draftTitle(text: string, expressions: string[], times: string[]) {
  const clean = (line: string) =>
    compact(
      line
        .replace(/\(\s*\)|\[\s*\]/g, ' ')
        .replace(/\b(daily|weekly|monthly|yearly|annually|every (day|week|month|year))\b/gi, ' ')
        .replace(/^[\s.።:;,|•…–—)\]-]+/u, '')
        .replace(
          /(?:\b(?:due|by|on|at|before|is|for|renew[s]?|and|or|through|until|to)\b|[\s,.:;|•…።–—([-])+$/gi,
          '',
        ),
    )
  let rest = text
  let stripped = ''
  let labelled = false
  for (const value of expressions) {
    const index = rest.indexOf(value)
    if (index < 0) continue
    const left = rest.slice(0, index)
    const prefix = left.trimEnd().replace(dateLabel, '')
    if (prefix !== left.trimEnd()) labelled = true
    const before = prefix.replace(
      /(?:\b(?:on|at|before|by|until|or|and|due)|(?:^|\s)(?:እስከ|ወይም|እና|በ))\s*$/i,
      '',
    )
    const after = rest.slice(index + value.length)
    if (clean(stripped + before) && /^\s*(?:[.!?።](?:\s|$)|[.!?።]{2,})/.test(after)) {
      stripped += before
      rest = ''
      break
    }
    // When a label follows a real title, the remainder is metadata or
    // instructions. Do not append it to the name of the reminder.
    if (labelled && clean(before) && !stripped.trim()) {
      stripped = before
      rest = ''
      break
    }
    stripped += before + ' '
    rest = after
  }
  let title = stripped + rest
  for (const part of times) if (part) title = title.replace(part, ' ')
  const lines = title.split(/\r?\n/).map(clean).filter(Boolean)
  let candidate = lines[0] || ''
  if (expressions.length && (labelled || expressions.length > 1)) {
    candidate = candidate
      .replace(/^(?:for|on|at|by)\s+/i, '')
      .replace(/^(?:UTC|GMT|EST|PST|EAT|CET|EDT|PDT)\b[.\s:–—-]*/i, '')
  }
  return (
    clean(candidate)
      .replace(/^\[([^\]]+)\]$/, '$1')
      .trim() || (expressions.length ? '' : compact(text.split('\n')[0]))
  ).slice(0, 120)
}

export function parseDraft(source: string, now = new Date()) {
  const text = source
    .trim()
    // A leading bracket can be a title or a due date, not just a chat time.
    // A time without a sender may be followed by a labelled deadline.
    .replace(
      /^\[([^\]\n]{1,65})\][ \t]*([^:\n]{1,45}:[ \t]*)?/gm,
      (prefix, stamp: string, sender = '') => {
        if (!chatTime.test(stamp.trim())) return prefix
        return dateLabel.test(sender) || /\b\d{4}\b/.test(sender) ? sender : ''
      },
    )
    .replace(
      /^\d{1,2}[./-]\d{1,2}[./-]\d{2,4},? \d{1,2}:\d{2}(?:\s?[ap]m)?\s+-\s+[^:\n]+:\s*/gim,
      '',
    )
  const { parts, weekly, billingDay } = dateParts(text, now)
  const uncertain = /\b(cancelled|canceled|postponed|tentative|tbc|tbd)\b/i.test(text)
  const times = clockExpressions(text)
  const single = parts.length === 1 && !uncertain ? parts[0].date : ''
  const sourceClock = parts.length <= 1 ? readClock(text, single) : undefined
  const reviewTime = sourceClock === 'review'
  const resolved = sourceClock && sourceClock !== 'review' ? sourceClock : undefined
  const date = resolved?.day ?? single
  const time = resolved?.time ?? ''
  const original = parts.map((p) => text.slice(p.start, p.end))
  const unmatched: string[] = []
  for (const clock of times) {
    const start = clock.index,
      end = start + clock[0].length
    const before = parts.find(
      (p) => p.end <= start && /^[ \t,፣]*(?:at|በ|ሰዓት)?[ \t]*$/i.test(text.slice(p.end, start)),
    )
    const after = parts.find(
      (p) => p.start >= end && /^[ \t,፣]*(?:on|በ)?[ \t]*$/i.test(text.slice(end, p.start)),
    )
    const part = before || after
    if (!part) {
      unmatched.push(clock[0])
      continue
    }
    part.start = Math.min(part.start, start)
    part.end = Math.max(part.end, end)
    const clockReading = readClock(text.slice(part.start, part.end), part.date)
    if (clockReading && clockReading !== 'review') {
      part.time = clockReading.time
      part.date = clockReading.day
    } else if (clockReading === 'review') part.time = ''
  }
  const repeat: Frequency = /\b(daily|every day)\b|በየቀኑ/i.test(text)
    ? 'daily'
    : weekly || /\b(weekly|every week)\b|በየሳምንቱ/i.test(text)
      ? 'weekly'
      : billingDay || /\b(monthly|every month)\b|በየወሩ/i.test(text)
        ? 'monthly'
        : /\b(yearly|annually|every year)\b|በየዓመቱ/i.test(text)
          ? 'yearly'
          : 'once'
  // Keep the original expression even for a failed conversion, so the
  // student can choose a date without losing the source text.
  const expressions = parts.map((p) => text.slice(p.start, p.end))
  const multiple = parts.length > 1
  const dateSource = (multiple || resolved?.zone || reviewTime ? expressions : original).join(' · ')
  const title = draftTitle(text, expressions, unmatched)
  const options = parts.map((p, i) => ({
    label: expressions[i],
    date: uncertain ? '' : p.date,
    time: p.time,
  }))
  return {
    title,
    date,
    time,
    repeat,
    ...(dateSource ? { dateSource } : {}),
    ...(reviewTime ? { reviewTime } : {}),
    ...(resolved?.zone ? { convertedTime: true } : {}),
    ...(multiple ? { options } : {}),
  }
}
