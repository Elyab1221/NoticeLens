import { compact } from './analysis'
import { readDates, validatedDate, normalizeDate } from './calendar-dates'
import { localDay, reminderTime, type Reminder } from './reminders'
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
export function taskSchedule(tasks: Task[], now: number) {
  const today = localDay(new Date(now))
  const due: Reminder[] = [],
    next: Reminder[] = []
  for (const task of tasks) {
    const i = nextIndex(task, today)
    const iso = occurrence(task, i)
    if (!iso) continue
    const events = taskEvents(task, iso)
    const current = events.filter((r) => r.at <= now).at(-1)
    if (current) due.push(current)
    const upcoming = events.find((r) => r.at > now) ?? taskEvents(task, occurrence(task, i + 1))[0]
    if (upcoming) next.push(upcoming)
  }
  return { due, next }
}

export function taskAlarms(tasks: Task[], now: number) {
  const today = localDay(new Date(now))
  const alarms = []
  for (const task of tasks) {
    const first = nextIndex(task, today)
    for (let i = first; i < first + 367; i++) {
      const iso = occurrence(task, i)
      if (!iso) break
      const events = taskEvents(task, iso)
      if (events[0].at > now + 732 * 86400000) break
      for (const { at, receipt } of events)
        if (at >= now - 3600000) alarms.push({ at, receipt, noticeId: task.id })
    }
  }
  return alarms
}

const dateLabel =
  /(?:\b(?:(?:application|submission|registration|payment)\s+)?(?:deadline|closing date|due date)|ቀነ\s*ገደ[ብቡ])(?:\s+(?:is|on|by))?\s*[:፡–—-]?\s*[([]?\s*$/i
const chatTime =
  /^(?:\d{1,2}[./-]\d{1,2}[./-]\d{2,4},?\s+)?\d{1,2}:\d{2}(?::\d{2})?(?:\s?[ap]m)?(?:,?\s+\d{1,2}[./-]\d{1,2}[./-]\d{2,4})?$/i

// Strip only expressions that have already been captured for the draft.
// Work on the complete message before choosing a line or enforcing title size.
function draftTitle(
  text: string,
  expressions: string[],
  times: string[],
  repeating: string[],
  relative: string[],
) {
  const clean = (line: string) =>
    compact(
      line
        .replace(/\(\s*\)|\[\s*\]/g, ' ')
        .replace(/\b(daily|weekly|monthly|yearly|annually|every (day|week|month|year))\b/gi, ' ')
        .replace(/^[\s.።:;,|•…–—)\]-]+/u, '')
        .replace(
          /(?:\b(?:due|by|on|at|is|for|renew[s]?|and|or|through|until|to)\b|[\s,.:;|•…።–—([-])+$/gi,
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
    const before = left.trimEnd().replace(dateLabel, '')
    const hasLabel = before !== left.trimEnd()
    if (hasLabel) labelled = true
    const after = rest.slice(index + value.length)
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
  for (const part of [...relative, ...times, ...repeating])
    if (part) title = title.replace(part, ' ')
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
  const weekday = text.match(
    /\b(?:every|next|on)\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i,
  )
  const billingDay = text.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+of (?:each|every) month\b/i)
  const dates = readDates(text)
  const matches = dates.map((d) => d.original)
  const relative = text.match(/\b(today|tomorrow)\b|ዛሬ|ነገ/gi) || []
  const ambiguous =
    matches.length + relative.length + Number(!!weekday) + Number(!!billingDay) !== 1 ||
    /\b(cancelled|canceled|postponed|tentative|tbc|tbd)\b/i.test(text)
  let date = ''
  if (!ambiguous) {
    if (matches.length) {
      date = validatedDate(dates[0]) || ''
      if (
        !date &&
        dates[0].status === 'ambiguous' &&
        !dates[0].ethiopian &&
        /[a-z]/i.test(matches[0]) &&
        !/\d{4}/.test(matches[0])
      ) {
        const current = normalizeDate(matches[0] + ' ' + now.getFullYear(), text)
        date =
          current && current >= localDay(now)
            ? current
            : normalizeDate(matches[0] + ' ' + (now.getFullYear() + 1), text) || ''
      }
    } else if (billingDay) {
      const day = Number(billingDay[1])
      if (day >= 1 && day <= 31) {
        for (let i = 0; i < 3; i++) {
          const value = new Date(now.getFullYear(), now.getMonth() + i, day, 12)
          if (value.getDate() === day && localDay(value) >= localDay(now)) {
            date = localDay(value)
            break
          }
        }
      }
    } else if (weekday) {
      const day = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(
        weekday[1].slice(0, 3).toLowerCase(),
      )
      const delta = (day - now.getDay() + 7) % 7
      date = localDay(
        new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate() + (delta || (/^next/i.test(weekday[0]) ? 7 : 0)),
          12,
        ),
      )
    } else
      date = localDay(
        new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate() + (/tomorrow|ነገ/i.test(relative[0] || '') ? 1 : 0),
        ),
      )
  }
  const times = [
    ...text.matchAll(
      /\b(?:(0?[1-9]|1[0-2])(?::([0-5]\d))?\s*([ap])\.?m\b|([01]?\d|2[0-3]):([0-5]\d)\b)/gi,
    ),
  ]
  let time = ''
  if (times.length === 1 && !/\b(UTC|GMT|EST|PST|EAT|CET|EDT|PDT)\b/i.test(text)) {
    const [, h, m, a, hh, mm] = times[0]
    const hour = a ? (Number(h) % 12) + (a.toLowerCase() === 'p' ? 12 : 0) : Number(hh)
    time = String(hour).padStart(2, '0') + ':' + (m || mm || '00')
  }
  const repeat: Frequency = /\b(daily|every day)\b|በየቀኑ/i.test(text)
    ? 'daily'
    : /^every/i.test(weekday?.[0] || '') || /\b(weekly|every week)\b|በየሳምንቱ/i.test(text)
      ? 'weekly'
      : billingDay || /\b(monthly|every month)\b|በየወሩ/i.test(text)
        ? 'monthly'
        : /\b(yearly|annually|every year)\b|በየዓመቱ/i.test(text)
          ? 'yearly'
          : 'once'
  // Keep the original expression even for a failed conversion, so the
  // student can choose a date without losing the source text.
  const range = dates[0]?.status === 'range'
  const expressions = range
    ? [
        text.slice(
          text.indexOf(matches[0]),
          text.lastIndexOf(matches[matches.length - 1]) + matches[matches.length - 1].length,
        ),
      ]
    : matches
  const dateSource = expressions.join(' · ')
  const title = draftTitle(
    text,
    expressions,
    times.map((m) => m[0]),
    [billingDay?.[0] || '', weekday?.[0] || ''],
    relative,
  )
  return {
    title,
    date,
    time,
    repeat,
    ...(dateSource ? { dateSource } : {}),
  }
}
