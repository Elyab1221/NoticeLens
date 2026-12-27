// Source clocks belong to the supplied civil day. A zoned time identifies
// an instant, whereas an unzoned time is interpreted on the user's device.
const two = (n: number) => String(n).padStart(2, '0')
export function localDay(date: Date) {
  return [date.getFullYear(), two(date.getMonth() + 1), two(date.getDate())].join('-')
}
export function localTime(date: Date) {
  return two(date.getHours()) + ':' + two(date.getMinutes())
}
export function validTime(value: string) {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)
}
export function displayTime(at: number, lang: string) {
  return new Date(at).toLocaleString(lang === 'am' ? 'am-ET-u-ca-gregory-nu-latn' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
}
export type SourceClock = {
  raw: string
  zone?: string
  at: number
  day: string
  time: string
}
export type ClockReading = SourceClock | 'review' | undefined

// Keep the zone with the clock, including its own colon. Never infer an
// offset from a short ambiguous abbreviation (e.g. CST), an Ethiopian
// calendar date, or the language the notice was written in.
const clockPattern =
  /(?<![\d:])(?:(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\b\.?|(\d{1,2}):(\d{2})(?!\d)|\b(noon|midnight)\b)(?:[ \t]*\(?(East Africa(?:n)? Time|E\.?A\.?T(?![a-z])|(?:UTC|GMT)\s*[+−-]\d{1,2}(?::?\d{2})?|UTC\b|GMT\b|Z\b|[+−-]\d{2}:?\d{2})\)?(?=$|[\s,.;:!?።)]))?/gi
export function clockExpressions(text: string) {
  return [...text.matchAll(clockPattern)]
}
function offsetMinutes(zone: string) {
  if (/^(?:E\.?A\.?T\.?|East Africa(?:n)? Time)$/i.test(zone)) return 180
  if (/^(?:Z|GMT|UTC)$/i.test(zone)) return 0
  const m = zone.match(/([+−-])(\d{1,2})(?::?(\d{2}))?$/)
  if (!m || Number(m[3] || 0) >= 60) return
  const minutes = Number(m[2]) * 60 + Number(m[3] || 0)
  if (minutes <= 14 * 60) return (m[1] === '+' ? 1 : -1) * minutes
}
export function readClock(text: string, iso: string): ClockReading {
  const matches = clockExpressions(text)
  if (
    /\b(?:Ethiopian (?:local |traditional )?(?:time|clock|hours)|local Ethiopian|local time in Ethiopia)\b|(?:ጠዋት|ከሰዓት|ማታ|ሌሊት|ረፋድ|የኢትዮጵያ ሰዓት|የአካባቢ ሰዓት)/i.test(
      text,
    )
  )
    return 'review'
  if (!matches.length)
    return /(?:\b(?:at|by)\s+\d{1,2}(?![\d/-])(?:\s*(?:o['’]?clock|hours?|hrs?|EAT|UTC|GMT|[ap]m)|[.:]\d+)\b|\d+\s*ሰዓት|\b\d{1,2}:\d+\b)/i.test(
      text,
    )
      ? 'review'
      : undefined
  if (matches.length !== 1 || !iso) return 'review'
  const match = matches[0]
  const [raw, hour12, minute12, ampm, hour24, minute24, word, zone] = match
  const tail = text.slice(match.index + raw.length)
  if (
    /^:\d|^\s*[+−-]\s*\d/.test(tail) ||
    (!zone &&
      (/^\s*[,([]?\s*(?:[A-Z]{2,6}\b|[A-Za-z_]+\/[A-Za-z_]+)/.test(tail) ||
        /^\s*[(,]?\s*(?:[a-z]+ ){0,3}(?:time|standard time|[ecmp][ds]t|ist|cet|bst|cat|wat)\b/i.test(
          tail,
        ))) ||
    (/\b(?:EAT|GMT|UTC|[ecmp][ds]t|IST|CET)\b/i.test(text) && !zone)
  )
    return 'review'
  if (ampm && (+hour12 < 1 || +hour12 > 12)) return 'review'
  const hour = word
    ? word.toLowerCase() === 'noon'
      ? 12
      : 0
    : ampm
      ? (+hour12 % 12) + (ampm.toLowerCase() === 'p' ? 12 : 0)
      : +hour24
  const time = two(hour) + ':' + (minute12 || minute24 || '00')
  if (!validTime(time)) return 'review'
  const civil = iso + 'T' + time + ':00'
  let at: number
  if (zone) {
    const offset = offsetMinutes(zone)
    if (offset === undefined) return 'review'
    at = Date.parse(civil + 'Z') - offset * 60000
  } else {
    at = Date.parse(civil)
    const local = new Date(at)
    // A wall clock in a DST gap or repeated hour needs confirmation.
    if (localDay(local) !== iso || localTime(local) !== time) return 'review'
    const shift = new Date(at + 86400000).getTimezoneOffset() - local.getTimezoneOffset()
    if (shift > 0 && localTime(new Date(at + shift * 60000)) === time) return 'review'
  }
  if (!Number.isFinite(at)) return 'review'
  const date = new Date(at)
  return { raw: raw.trim(), zone, at, day: localDay(date), time: localTime(date) }
}
