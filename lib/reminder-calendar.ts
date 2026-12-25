import {
  dueLabel,
  localDay,
  reminderTime,
  type Deadline,
  type ReminderPreferences,
} from './reminders'
import type { T } from './types'

function stamp(ms: number) {
  return new Date(ms)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z')
}

// iCalendar content lines are limited to 75 octets, including the continuation space.
// Never split a multi-byte Ethiopic character.
function fold(line: string) {
  const encoder = new TextEncoder()
  let width = 0
  let result = ''
  for (const ch of line) {
    const size = encoder.encode(ch).length
    if (width + size > 75) {
      result += '\r\n '
      width = 1
    }
    result += ch
    width += size
  }
  return result
}

function escapeText(value: string) {
  return value.replace(/[\\;,]/g, '\\$&').replace(/\r\n|\n|\r/g, '\\n')
}

// Each event is a private reminder at the preferred time, never an inferred deadline time.
// Calendar services might sync this file, so exclude document names, quotes and contents.
export function reminderCalendar(
  dates: Deadline[],
  prefs: ReminderPreferences,
  now: number,
  origin: string,
  t: T,
) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//NoticeLens//Deadline reminders//EN',
    'CALSCALE:GREGORIAN',
  ]
  for (const { notice, iso } of dates) {
    if (!prefs.enabled || !/^[\w-]+$/.test(notice.id)) continue
    for (const offset of prefs.days) {
      const at = reminderTime(iso, offset, prefs.time)
      if (at <= now) continue
      const label = 'NoticeLens · ' + dueLabel(iso, localDay(new Date(at)), t) + ' · ' + iso
      const link = new URL('/#notice/' + notice.id + '/dates', origin).href
      lines.push(
        'BEGIN:VEVENT',
        'UID:' + notice.id + '-' + iso + '-' + offset + '@noticelens',
        'DTSTAMP:' + stamp(now),
        'DTSTART:' + stamp(at),
        'DURATION:PT5M',
        'CLASS:PRIVATE',
        'TRANSP:TRANSPARENT',
        'SUMMARY:' + escapeText(label),
        'URL:' + link,
        'DESCRIPTION:' +
          escapeText(
            t(
              'Check the original notice for the exact cutoff.',
              'ትክክለኛውን ሰዓት በዋናው ማስታወቂያ ላይ ያረጋግጡ።',
            ) +
              '\n' +
              link,
          ),
        'BEGIN:VALARM',
        'TRIGGER:PT0S',
        'ACTION:DISPLAY',
        'DESCRIPTION:' + escapeText(label),
        'END:VALARM',
        'END:VEVENT',
      )
    }
  }
  if (!lines.includes('BEGIN:VEVENT')) return ''
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}

export function taskCalendar(task: import('./planner').Task, first: string, now: number) {
  const [, month, day] = task.date.split('-').map(Number)
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//NoticeLens//Planner//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    'UID:' + task.id + '@noticelens',
    'DTSTAMP:' + stamp(now),
    'DTSTART:' + first.replaceAll('-', '') + 'T' + task.time.replace(':', '') + '00',
    'DURATION:PT30M',
    'CLASS:PRIVATE',
    'SUMMARY:' + escapeText(task.title),
  ]
  if (task.repeat !== 'once') {
    // The negative month day supplies the last day of shorter months.
    let rule = 'RRULE:FREQ=' + task.repeat.toUpperCase()
    if (task.repeat === 'monthly' && day > 28) rule += ';BYMONTHDAY=' + day + ',-1;BYSETPOS=1'
    if (task.repeat === 'yearly' && month === 2 && day === 29)
      rule += ';BYMONTH=2;BYMONTHDAY=29,-1;BYSETPOS=1'
    lines.push(rule)
  }
  for (const minutes of task.lead ? [task.lead, 0] : [0]) {
    const trigger = !minutes
      ? 'PT0S'
      : minutes >= 1440
        ? '-P' + minutes / 1440 + 'D'
        : '-PT' + minutes + 'M'
    lines.push(
      'BEGIN:VALARM',
      'TRIGGER:' + trigger,
      'ACTION:DISPLAY',
      'DESCRIPTION:' + escapeText(task.title),
      'END:VALARM',
    )
  }
  lines.push('END:VEVENT', 'END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}
