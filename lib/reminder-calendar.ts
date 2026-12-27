import {
  alertRule,
  localDay,
  eventAlertAt,
  eventIdentity,
  type Receipts,
  type Deadline,
  type ReminderPreferences,
} from './reminders'
import { reminderLabel } from './timeline'
import type { T } from './types'
import { byDay, readingFor } from './calendar-dates'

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

// Keep date-only events all-day. An explicit cutoff is a separate instant
// from the user's alarm schedule, even when the user overrides alert times.
export function reminderCalendar(
  dates: Deadline[],
  prefs: ReminderPreferences,
  now: number,
  origin: string,
  t: T,
  includeTitle = false,
  receipts?: Receipts,
) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//NoticeLens//Deadline reminders//EN',
    'CALSCALE:GREGORIAN',
  ]
  const seen = new Set<string>()
  for (const date of [...dates].sort(byDay)) {
    const { notice, iso } = date
    const rule = alertRule(date, prefs)
    const identity =
      eventIdentity(date) + '/' + (rule.enabled ? rule.days.join(',') + '-' + rule.time : 'off')
    const uid = date.key.replaceAll('/', '-') + '@noticelens'
    if (
      seen.has(identity) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(iso) ||
      iso < localDay(new Date(now)) ||
      !/^[\w-]+$/.test(notice.id)
    )
      continue
    seen.add(identity)
    const link = new URL('/#notice/' + notice.id + '/dates', origin).href
    const reading = readingFor(date.fact)
    const calendarNote = reading?.ethiopian
      ? (date.dateSource === 'custom'
          ? t(
              'Custom reminder date chosen on this device. Check the date with the issuer.',
              'በዚህ መሣሪያ የግል ማስታወሻ ቀን ተመርጧል። ከአውጪው ጋር ያረጋግጡ።',
            )
          : date.dateSource === 'ethiopian'
            ? t(
                'Ethiopian date converted for this reminder. Check the conflicting dates with the issuer.',
                'የኢትዮጵያ ቀን ለዚህ ማስታወሻ ተቀይሯል። የሚጋጩትን ቀናት ከአውጪው ጋር ያረጋግጡ።',
              )
            : date.confirmedByUser
              ? t(
                  'Gregorian date chosen on this device. Check the conflicting dates with the issuer.',
                  'የጎርጎርዮስ ቀን በዚህ መሣሪያ ተመርጧል። የሚጋጩትን ቀናት ከአውጪው ጋር ያረጋግጡ።',
                )
              : t('Ethiopian calendar', 'የኢትዮጵያ ቀን አቆጣጠር')) +
        ' · ' +
        reading.ethiopian +
        '\n'
      : ''
    const name = includeTitle ? notice.title : 'NoticeLens'
    const event = reminderLabel(date, t)
    const label = name + ' · ' + event + ' · ' + iso
    lines.push(
      'BEGIN:VEVENT',
      'UID:' + uid,
      'DTSTAMP:' + stamp(now),
      date.clock
        ? 'DTSTART:' + stamp(date.clock.at)
        : 'DTSTART;VALUE=DATE:' + iso.replaceAll('-', ''),
      'CLASS:PRIVATE',
      'TRANSP:TRANSPARENT',
      'SUMMARY:' + escapeText(label),
      'URL:' + link,
      'DESCRIPTION:' +
        escapeText(
          calendarNote +
            event +
            ' · ' +
            (date.clock
              ? date.sourceIso +
                ' · ' +
                date.clock.raw +
                (!date.clock.zone ? ' · ' + t('Device time', 'የመሣሪያ ሰዓት') : '')
              : t(
                  'No time stated. Check the original notice.',
                  'ሰዓቱ አልተገለጸም። ዋናውን ማስታወቂያ ይመልከቱ።',
                )) +
            '\n' +
            link,
        ),
    )
    if (rule.enabled)
      for (const offset of new Set(rule.days)) {
        const receipt = receipts?.get(date.key + '/' + offset)
        if (receipt?.dismissed) continue
        const at = receipt?.snoozedUntil ?? eventAlertAt(date, offset, rule)
        if (at <= now) continue
        lines.push(
          'BEGIN:VALARM',
          'TRIGGER;VALUE=DATE-TIME:' + stamp(at),
          'ACTION:DISPLAY',
          'DESCRIPTION:' + escapeText(label),
          'END:VALARM',
        )
      }
    lines.push('END:VEVENT')
  }
  if (!lines.includes('BEGIN:VEVENT')) return ''
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}

export function downloadCalendar(data: string, filename: string) {
  if (!data) return
  const url = URL.createObjectURL(new Blob([data], { type: 'text/calendar;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 60000)
}

export function taskCalendar(
  task: import('./planner').Task,
  first: string,
  now: number,
  alerts = true,
) {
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
    'DESCRIPTION:' + escapeText(task.title + '\nNoticeLens · ' + task.time),
  ]
  if (task.repeat !== 'once') {
    // The negative month day supplies the last day of shorter months.
    let rule = 'RRULE:FREQ=' + task.repeat.toUpperCase()
    if (task.repeat === 'monthly' && day > 28) rule += ';BYMONTHDAY=' + day + ',-1;BYSETPOS=1'
    if (task.repeat === 'yearly' && month === 2 && day === 29)
      rule += ';BYMONTH=2;BYMONTHDAY=29,-1;BYSETPOS=1'
    lines.push(rule)
  }
  if (alerts)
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
