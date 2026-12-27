import type { T } from './types'
import { compact, locate } from './passage'

const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const month =
  '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)'
const etNames = [
  'መስከረም|meskerem|maskaram',
  'ጥቅምት|tikimt|teqemt|tiqimt|tekemt',
  'ኅዳር|ህዳር|ሕዳር|hidar|hedar',
  'ታኅሣሥ|ታህሳስ|tahsas|tahisas',
  'ጥር|tir|ter',
  'የካቲት|yekatit|yakatit',
  'መጋቢት|megabit|megabite|magabit',
  'ሚያዝያ|miazia|miyazia|miyazya',
  'ግንቦት|ginbot|genbot',
  'ሰኔ|sene|sanie',
  'ሐምሌ|ሃምሌ|hamle|hamlie',
  'ነሐሴ|ነሃሴ|nehase|nehassie|nahase',
  'ጳጉሜን?|pagume[nm]?|pagumen|pagumien',
]
const etMonths = etNames.map((names) => new RegExp('^(?:' + names + ')$', 'i'))
const et = '(?:' + etNames.join('|') + ')'
const day = '\\d{1,2}(?:st|nd|rd|th)?'
const era = `(?:(?<![a-z])E\\.?\\s*C\\.?(?![a-z])|Ethiopian calendar|ዓ\\.?\\s*ም\\.?|ዓመተ ምሕረት)`
const gc =
  String.raw`\b(?:DAY\s+MONTH|MONTH\.?\s+DAY)(?:,?\s+\d{4})?\b|\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}([./-])\d{1,2}\1\d{2,4}\b`
    .replaceAll('DAY', day)
    .replaceAll('MONTH', month)
const ec =
  String.raw`(?<![a-z])(?:ET\s*[0-9፩-፼]{1,3}|[0-9፩-፼]{1,3}\s+ET)(?:\s*ቀን)?(?:[,፣]?\s*[0-9፩-፼]{4})?(?![\d፩-፼])|\b\d{4}(?=\s*(?:E\.?\s*C\.?(?![a-z])|ዓ\.?ም))`.replaceAll(
    'ET',
    et,
  )
const matcher = new RegExp('(?:' + gc + '|' + ec + ')', 'giu')
const marker = new RegExp('^\\s*' + era, 'iu')
const etParts = new RegExp('(' + et + ')', 'iu')
const review =
  /\b(?:tentative(?:ly)?|approximately|approximate|subject to change|estimated|to be confirmed|not confirmed|may change|provisional|unconfirmed|postponed|cancel(?:l)?ed|tbc|tbd|extended from|might|may be|unclear|possibly|if available|to be announced|tba|do not|must not|unless|no longer|superseded|withdrawn|not due|deadline (?:is |was )?not)\b|ሊሆን|በግምት|ተሰርዟል|ተራዝሟል/i
export type DateStatus =
  | 'gregorian'
  | 'ethiopian'
  | 'paired'
  | 'conflict'
  | 'ambiguous'
  | 'range'
  | 'multiple'
  | 'tentative'
export type DateReading = {
  original: string
  gregorian?: string
  ethiopian?: string
  iso?: string
  status: DateStatus
}
type Token = { start: number; end: number; raw: string; text: string; ethiopian: boolean }

function tokens(text: string) {
  const results: Token[] = []
  for (const match of text.matchAll(matcher)) {
    const raw = match[0],
      start = match.index
    if (start < (results.at(-1)?.end ?? 0)) continue
    const suffix = marker.exec(text.slice(start + raw.length, start + raw.length + 36))?.[0] || ''
    const date = raw + suffix
    results.push({
      start,
      end: start + date.length,
      raw,
      text: date,
      ethiopian: !!suffix || etParts.test(raw),
    })
  }
  return results
}
// Preserve lexical matches for translation checks. Calendar events use
// readDates so a date and its verified equivalent never become two reminders.
export function dateMatches(quote: string) {
  return tokens(quote).map((t) => t.raw)
}
function gregorianISO(raw: string) {
  let y: number, m: number, d: number
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    ;[y, m, d] = raw.split('-').map(Number)
  } else if (/^\d{1,2}[./-]\d{1,2}[./-]\d{4}$/.test(raw)) {
    const [a, b, year] = raw.split(/[./-]/).map(Number)
    if (a <= 12 && b <= 12 && a !== b) return
    ;[y, m, d] = a > 12 ? [year, b, a] : [year, a, b]
  } else {
    const parts = raw
      .replace(/(\d)(st|nd|rd|th)\b/gi, '$1')
      .replace(/[,.]/g, '')
      .toLowerCase()
      .split(/\s+/)
    if (parts.length !== 3) return
    y = Number(parts[2])
    m = months.indexOf(parts[0].slice(0, 3)) + 1
    d = Number(parts[m ? 1 : 0])
    if (!m) m = months.indexOf(parts[1].slice(0, 3)) + 1
  }
  if (!m || !d || !y || y < 1900 || y > 2300) return
  const date = new Date(Date.UTC(y, m - 1, d))
  if (date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d)
    return date.toISOString().slice(0, 10)
}

let formatter: Intl.DateTimeFormat | undefined
// Use one UTC calendar for both checking a pair and finding an exact inverse.
// A chronological key avoids local offsets or a constant "seven years" guess.
function ethiopianKey(raw: string) {
  const name = etParts.exec(raw)?.[0]
  const numbers = raw.match(/\d+/g)
  if (!name || numbers?.length !== 2 || numbers[1].length !== 4 || numbers[0].length > 2) return
  const [day, year] = numbers.map(Number)
  const month = etMonths.findIndex((re) => re.test(name)) + 1
  if (!month || day < 1 || day > (month === 13 ? 6 : 30)) return
  return year * 10000 + month * 100 + day
}

function ethiopianAt(ms: number) {
  try {
    formatter ??= new Intl.DateTimeFormat('en-u-ca-ethiopic-nu-latn', {
      timeZone: 'UTC',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    })
    if (formatter.resolvedOptions().calendar !== 'ethiopic') return
    const parts = formatter.formatToParts(ms)
    const read = (part: string) => Number(parts.find((p) => p.type === part)?.value)
    const key = read('year') * 10000 + read('month') * 100 + read('day')
    return Number.isInteger(key) ? key : undefined
  } catch {
    return
  }
}

function corresponding(iso: string, etRaw: string): boolean | undefined {
  const requested = ethiopianKey(etRaw)
  const actual = ethiopianAt(Date.parse(iso + 'T00:00:00Z'))
  if (requested !== undefined && actual !== undefined) return requested === actual
}

// The inverse is offered as a choice, never as a verified source date.
// Binary search over supported civil days also rejects nonexistent Pagumen 6.
export function ethiopianEquivalent(raw: string) {
  const requested = ethiopianKey(raw)
  if (requested === undefined) return
  const day = 86400000
  let start = Date.UTC(1900, 0, 1) / day
  let end = Date.UTC(2300, 11, 31) / day
  while (start <= end) {
    const index = Math.floor((start + end) / 2)
    const key = ethiopianAt(index * day)
    if (key === undefined) return
    if (key === requested) return new Date(index * day).toISOString().slice(0, 10)
    if (key < requested) start = index + 1
    else end = index - 1
  }
}

export function validGregorianDay(iso: string) {
  return typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(iso) && gregorianISO(iso) === iso
}

function isPair(gap: string) {
  if (gap.length >= 60) return false
  return /^(?:\s*(?:G\.?\s*C\.?|Gregorian(?: calendar)?|እ\.?ኤ\.?አ\.?)?\s*[,=/[(፣]?\s*(?:equivalent to|corresponding to|Ethiopian calendar|E\.?C\.?)?\s*)$/i.test(
    gap,
  )
}

export function readDates(text: string): DateReading[] {
  const found = tokens(text)
  const entries: DateReading[] = []
  for (let i = 0; i < found.length; i++) {
    const a = found[i],
      b = found[i + 1]
    if (b && a.ethiopian !== b.ethiopian && isPair(text.slice(a.end, b.start))) {
      const [g, e] = a.ethiopian ? [b, a] : [a, b]
      const gap = text.slice(a.end, b.start)
      const end =
        b.end +
        (/[[(]/.test(gap) ? text.slice(b.end, b.end + 8).match(/^\s*[\])]/)?.[0].length || 0 : 0)
      const iso = gregorianISO(g.raw)
      const same = iso ? corresponding(iso, e.raw) : undefined
      entries.push({
        original: text.slice(a.start, end),
        gregorian: g.text,
        ethiopian: e.text,
        iso: same ? iso : undefined,
        status: same ? 'paired' : same === false ? 'conflict' : 'ambiguous',
      })
      i++
    } else if (a.ethiopian) {
      entries.push({ original: a.text, ethiopian: a.text, status: 'ethiopian' })
    } else {
      const iso = gregorianISO(a.raw)
      entries.push({
        original: a.text,
        gregorian: a.text,
        iso,
        status: iso ? 'gregorian' : 'ambiguous',
      })
    }
  }
  if (entries.length > 1) {
    const range = found.some(
      (part, i) =>
        i > 0 &&
        /^\s*(?:to|until|through|[-–—]|እስከ)\s*$/i.test(text.slice(found[i - 1].end, part.start)),
    )
    for (const d of entries) if (d.status !== 'conflict') d.status = range ? 'range' : 'multiple'
  } else if (entries[0]) {
    // Incomplete endpoints such as "March 12–15, 2027" are not single dates.
    const entry = entries[0]
    const start = found[0].start
    const prefix = text
      .slice(0, start)
      .match(/\b\d{1,2}(?:st|nd|rd|th)?\s*(?:[-–—]|to|through)\s*$/i)?.[0]
    const suffix = text
      .slice(start + entry.original.length)
      .match(
        /^\s*(?:[-–—]|to|through)\s*\d{1,2}(?:st|nd|rd|th)?\b(?!:\d|\s*[ap]\.?m\b)(?:,?\s+\d{4})?/i,
      )?.[0]
    if ((prefix || suffix) && entry.status !== 'conflict') {
      entry.status = 'range'
      entry.original = (prefix || '') + entry.original + (suffix || '')
    } else if (review.test(text) && entry.status !== 'conflict') entry.status = 'tentative'
  }
  return entries
}
export function validatedDate(d?: DateReading) {
  return d && (d.status === 'gregorian' || d.status === 'paired') ? d.iso : undefined
}
export function normalizeDate(raw: string, quote: string) {
  const entries = readDates(quote || raw)
  const d = entries.find((d) => [d.original, d.gregorian, d.ethiopian].includes(raw))
  if (d) return validatedDate(d)
  if (review.test(quote) || new RegExp(era, 'iu').test(quote)) return
  return gregorianISO(raw)
}
export function calendarLabel(status: DateStatus | undefined, t: T, sentence = false) {
  switch (status) {
    case 'paired':
      return (
        t('Gregorian and Ethiopian dates match', 'የጎርጎርዮስና የኢትዮጵያ ቀኖች ይዛመዳሉ') +
        (sentence ? t('.', '።') : '')
      )
    case 'conflict':
      return t(
        'The Gregorian and Ethiopian dates disagree. Confirm with the issuer.',
        'የጎርጎርዮስና የኢትዮጵያ ቀኖች አይዛመዱም። ከአውጪው ጋር ያረጋግጡ።',
      )
    case 'ethiopian':
      return t(
        'Ethiopian calendar. Confirm the Gregorian date.',
        'የኢትዮጵያ ቀን አቆጣጠር። የጎርጎርዮስ ቀን ያረጋግጡ።',
      )
    case 'multiple':
      return t('Multiple dates. Confirm the intended date.', 'ብዙ ቀናት አሉ። የታሰበውን ቀን ያረጋግጡ።')
    case 'range':
      return t('Date range. Confirm the closing date.', 'የቀን ክልል። መዝጊያውን ቀን ያረጋግጡ።')
    case 'tentative':
      return t('This date needs confirmation.', 'ይህ ቀን ማረጋገጫ ይፈልጋል።')
    case 'ambiguous':
      return t('The calendar date is unclear. Confirm the date.', 'የተጠቀሰው ቀን ግልጽ አይደለም። ቀኑን ያረጋግጡ።')
    default:
      return ''
  }
}

export function readingFor(f: Pick<import('./types').Fact, 'quote' | 'value'>) {
  const value = compact(f.value)
  return readDates(f.quote).find((e) =>
    [e.original, e.gregorian, e.ethiopian].some((s) => !!s && compact(s) === value),
  )
}

// Older local releases flagged all quotes containing E.C. as ambiguous.
// Only recover a verifiable pair with its original page and no conflicting ISO.
export function reconcileDates(notice: import('./types').Notice) {
  let changed = false
  const seen = new Set<string>()
  const facts = notice.facts.flatMap((f) => {
    if (f.kind !== 'date') return [f]
    const d = readingFor(f)
    if (!d?.gregorian) return [f]
    const page = notice.pages[f.page - 1]
    if (!locate(page, f.quote)) return [f]
    const key = JSON.stringify([f.page, f.quote, d.original])
    if (seen.has(key)) {
      changed = true
      return []
    }
    seen.add(key)
    const iso = validatedDate(d)
    if (f.value === d.original && f.iso === iso) return [f]
    changed = true
    // Never repair a contradictory stored ISO by guessing which day was intended.
    if (f.iso && iso && f.iso !== iso) return [{ ...f, uncertain: true }]
    const blocked = page.ocr && (page.confidence ?? 0) < 65
    return [
      {
        ...f,
        value: d.original,
        iso: blocked ? undefined : iso,
        uncertain: blocked || !iso || (!d.ethiopian && !!f.uncertain),
      },
    ]
  })
  return changed ? { ...notice, facts } : notice
}

// Compare civil dates before review flags. ISO date-only strings sort
// chronologically even across time zones. Unresolved events follow dated ones.
export function byDay(a: { iso?: string }, b: { iso?: string }) {
  return (a.iso || 'z').localeCompare(b.iso || 'z')
}

export function orderedDateFacts(facts: import('./types').Fact[]) {
  return facts
    .filter((f) => f.kind === 'date')
    .map((f) => ({ fact: f, iso: readingFor(f)?.iso }))
    .sort(byDay)
    .map((row) => row.fact)
}

// A displayed Gregorian candidate is not a validated calendar pair.
// Only a separate user confirmation can choose one of these for a reminder.
export function disputedGregorian(f: Pick<import('./types').Fact, 'quote' | 'value'>) {
  const dates = readDates(f.quote)
  if (dates.length !== 1 || review.test(f.quote)) return
  const d = dates[0]
  if (
    !d.ethiopian ||
    !d.gregorian ||
    !['ambiguous', 'conflict'].includes(d.status) ||
    ![d.original, d.gregorian, d.ethiopian].includes(f.value)
  )
    return
  return gregorianISO(d.gregorian)
}

// Format only a resolved Gregorian day for display. Keep dual-calendar
// text, uncertainty, original quotations and stored reminder keys intact.
const amDate = new Intl.DateTimeFormat('am-ET-u-ca-gregory', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})
export function dateHeading(value: string, t: T) {
  if (t('en', 'am') !== 'am') return value
  const [reading] = readDates(value)
  const iso = validatedDate(reading)
  if (!iso || !reading.gregorian) return value
  const label = amDate.format(new Date(iso + 'T00:00:00Z')) + ' እ.ኤ.አ.'
  return value.replace(reading.gregorian, label)
}
