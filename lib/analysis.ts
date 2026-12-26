import type { Fact, Language, Notice, PageData } from './types'

const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const month =
  '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)'
const eth = '(?:መስከረም|ጥቅምት|ኅዳር|ህዳር|ታኅሣሥ|ታህሳስ|ጥር|የካቲት|መጋቢት|ሚያዝያ|ግንቦት|ሰኔ|ሐምሌ|ሃምሌ|ነሐሴ|ጳጉሜ)'
const dates = new RegExp(
  String.raw`\b(?:\d{1,2}(?:st|nd|rd|th)?\s+MONTH|MONTH\s+\d{1,2}(?:st|nd|rd|th)?)(?:,?\s+\d{4})?\b|\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b|ETH\s*[0-9፩-፼]+(?:\s*ቀን)?(?:\s*[0-9፩-፼]{4})?`
    .replaceAll('MONTH', month)
    .replace('ETH', eth),
  'gi',
)
export const compact = (s: string) => s.replace(/\s+/g, ' ').trim()
export const detect = (text: string): Language =>
  (text.match(/[\u1200-\u137f]/g)?.length || 0) > (text.match(/[a-z]/gi)?.length || 0) ? 'am' : 'en'
export function normalizeDate(raw: string, quote: string) {
  if (
    /ዓ\.?ም|ዓመተ|(?<![a-z])E\.?C\.?(?![a-z])|Ethiopian calendar|tentative|approximate|subject to change|በግምት/i.test(
      quote,
    )
  )
    return
  let y, m, d
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    ;[y, m, d] = raw.split('-').map(Number)
  } else {
    const parts = raw
      .replace(/(\d)(st|nd|rd|th)\b/gi, '$1')
      .replace(',', '')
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
  if (date.getUTCMonth() === m - 1 && date.getUTCDate() === d)
    return date.toISOString().slice(0, 10)
}
export function splitSentences(text: string) {
  return text
    .replace(/\r/g, '')
    .split(/(?:\n+|(?<=[.!?።])\s+)/u)
    .map(compact)
    .filter((x) => x.length > 2)
}
export function dateMatches(quote: string) {
  return Array.from(quote.matchAll(dates), (m) => m[0])
}
export function analyzeLocal(pages: PageData[], file: File): Notice {
  const text = pages.map((p) => p.text).join('\n')
  const lang = detect(text)
  const lines = splitSentences(text)
  const title =
    pages[0]?.heading ||
    lines.find(
      (s) =>
        s.length >= 5 &&
        s.length <= 98 &&
        !/[.!?።]$/.test(s) &&
        /scholarship|admission|notice|announcement|application|registration|ማስታወቂያ|ምዝገባ|ዕድል/i.test(
          s,
        ),
    ) ||
    lines.find((s) => s.length >= 5 && s.length <= 125) ||
    file.name
  const facts: Fact[] = []
  const warnings: string[] = []
  pages.forEach((p, index) => {
    for (const quote of splitSentences(p.text)) {
      if (facts.length >= 150) {
        if (!warnings.length) warnings.push('limit')
        break
      }
      const optional =
        /\b(optional|recommended|encouraged|may include|not (?:mandatory|required))\b|በፍላጎት|አማራጭ/i.test(
          quote,
        )
      const uncertain =
        /\b(might|may be|unclear|possibly|not confirmed|if available|to be (announced|confirmed)|TBA|TBD|provisional|estimated|subject to change|do not|must not|not required|not eligible|except|unless|cancelled|extended from)\b|ሊሆን|አያስፈልግ|አይፈቀድም|አይችሉም|የለባቸውም|አይቀበልም/i.test(
          quote,
        ) ||
        quote.length > 800 ||
        (p.ocr && (p.confidence ?? 0) < 65)
      const add = (kind: Fact['kind'], value = quote, extra: Partial<Fact> = {}) =>
        facts.push({ kind, page: index + 1, quote, value, uncertain, optional, ...extra })
      const matches = dateMatches(quote)
      for (const date of matches.slice(0, 6)) {
        const iso = normalizeDate(date, quote)
        add('date', date, { iso, uncertain: uncertain || !iso || matches.length !== 1 })
      }
      if (
        !matches.length &&
        /\b(deadline|due date|closing date|interview date|exam date|next (?:week|month|friday)|within \d+ days)\b|ቀነ\s*ገደ[ብቡ]/i.test(
          quote,
        )
      )
        add('unclear', quote, { uncertain: true })
      if (
        /\beligib(?:le|ility)\b|\b(C?GPA|citizens?(?:hip)?|residents?|aged|enrolled|undergraduate students?|postgraduate students?|grade \d+ students?)\b|ብቁ|አማካይ ውጤት|ዜጋ|ዜጎች|የ(?:መጀመሪያ|ሁለተኛ|ድኅረ ምረቃ)(?: ዲግሪ)? ተማሪ|የ?\d{1,2}ኛ ክፍል ተማሪ/i.test(
          quote,
        )
      )
        add('eligibility')
      if (
        /\b(?:must not|shall not|not (?:eligible|accepted|permitted|allowed)|ineligible|prohibited|only one application|excluded)\b|አይፈቀድም|አይችሉም|የለባቸውም|አይቀበልም/i.test(
          quote,
        )
      )
        add('restriction', quote, { uncertain: p.ocr, optional: false })
      if (
        /\b(transcripts?|certificates?|cover letter|curriculum vitae|concept note|recommendation letters?|letters? of recommendations?|copies? of|proof of|identity card|passport|personal statement|school ID|student ID|birth record|résumé|CV|motivation letter)\b|የውጤት መግለጫ|መታወቂያ|የምስክር ወረቀት|የምስክር ደብዳቤ|የግል መግለጫ/i.test(
          quote,
        )
      )
        add('document')
      else if (
        /\b(submit|register|send|apply (?:via|at|by|through|online)|bring|deliver|complete (?:a|the)|upload|collect|attend|fill (?:in|out))\b|ያቅርቡ|ያስገቡ|ይመዝገቡ|ማቅረብ|ይላኩ|ይሙሉ|ይዘው ይምጡ/i.test(
          quote,
        )
      )
        add('instruction')
      else if (/\b(must|required to|need to|shall|mandatory)\b|መሆን አለባቸው|ያስፈልጋል/i.test(quote))
        add('requirement')
      else if (uncertain && !matches.length) add('unclear')
      if (
        !facts.some((f) => f.kind === 'purpose') &&
        /invites applications|pleased to announce|scholarship is (available|open)|purpose of|የሚያመለክት/i.test(
          quote,
        )
      )
        add('purpose')
      if (/\bGPA\b/.test(quote) && !facts.some((f) => f.kind === 'term'))
        add('term', 'GPA', { note: 'Grade point average' })
    }
  })
  const category = /scholarship|የትምህርት ዕድል/i.test(text)
    ? 'Scholarship'
    : /admission|መግቢያ/i.test(text)
      ? 'Admission'
      : /application|ማመልከቻ/i.test(text)
        ? 'Application'
        : 'Notice'
  return {
    // randomUUID can be unavailable when previewing a local server over LAN.
    id:
      crypto.randomUUID?.() ??
      Array.from(crypto.getRandomValues(new Uint8Array(16)), (value) =>
        value.toString(16).padStart(2, '0'),
      ).join(''),
    title,
    category,
    language: lang,
    created: Date.now(),
    pages,
    original: file,
    facts,
    checked: [],
    translations: [],
    warnings,
  }
}
