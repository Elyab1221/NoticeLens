import { dateContinuation, suspiciousLayout, textContinuation, section, marker } from './layout'
import type { Fact, Language, Notice, PageData } from './types'

import { readDates, validatedDate } from './calendar-dates'
export { normalizeDate, dateMatches } from './calendar-dates'
import { compact } from './passage'
export { compact } from './passage'
export const detect = (text: string): Language =>
  (text.match(/[\u1200-\u137f]/g)?.length || 0) > (text.match(/[a-z]/gi)?.length || 0) ? 'am' : 'en'
export function splitSentences(text: string, wrapped = false) {
  const parts = text.replace(/\r\n?/g, '\n').split(/(\n+|(?<=[.!?።])\s+)/u)
  const lines: string[] = []
  for (let i = 0; i < parts.length; i += 2) {
    const line = compact(parts[i])
    if (!line) continue
    const last = lines.at(-1)
    const gap = parts[i - 1] || ''
    if (
      last &&
      last.length < 1200 &&
      !/\n\s*\n/.test(gap) &&
      (dateContinuation(last, line) ||
        /^(?:\(?\d{1,3}|[a-z])\.$/i.test(last) ||
        (wrapped && gap.includes('\n') && textContinuation(last, line)))
    )
      lines[lines.length - 1] = last + ' ' + line
    else lines.push(line)
  }
  return lines.filter((x) => x.length > 2)
}

// Only recognize an organization on its own line. Preserve its spelling in
// opportunity lists and local section translations.
export function isInstitutionHeading(line: string) {
  return (
    line.length < 115 &&
    !/\b(scholarship|admissions?|notice|announcements?|application|students?|registration|deadline|programmes?)\b/i.test(
      line,
    ) &&
    /^(?:(?:University|College|Institute|Ministry) of [A-Z][\p{L}’'&.-]*(?: (?:of|and|[A-Z][\p{L}’'&.-]*)){0,5}|[A-Z][\p{L}’'&.-]*(?: (?:of|and|[A-Z][\p{L}’'&.-]*)){0,8} (?:University|College|Foundation|Institute|School)|[\u1200-\u137f ]+ (?:ዩኒቨርሲቲ|ኮሌጅ|ትምህርት ቤት))$/u.test(
      line,
    )
  )
}

// A mention of a population or previous scholarship class is not a condition.
// Use the same safeguards on newly extracted pages and older saved notices.
export function eligibilityContext(text: string) {
  if (
    /^(?:eligibility(?: (?:criteria|requirements))?|who can apply|ብቁነት|የብቁነት መስፈርቶች)\s*[:?፡]?$/i.test(
      text,
    )
  )
    return 'background'
  const history =
    /\b(?:last year|past recipients|previous (?:year|class|scholars?|recipients?|students?|applicants?)|attended (?:our|the) (?:event|ceremony)|received (?:support|funding|scholarships?)|information session|orientation (?:meeting|session)|used to (?:require|be))\b|ባለፈው ዓመት|በቀድሞው ዙር/i.test(
      text,
    )
  const rule =
    /\b(?:must|shall|only|open to|restricted to|limited to|eligible|eligibility|require[ds]?|at least|minimum|min\.?|need to|applicants? (?:are|should)|may apply|can apply)\b|≥|>=|መሆን አለ|ይገባል|ብቁ|ቢያንስ|ብቻ|ዝቅተኛ|የሚማሩ/i.test(
      text,
    )
  if (history)
    return /\b(must|shall|eligible|currently)\b|አለባቸው/i.test(text) ? 'review' : 'background'
  if (
    /\b(?:former|past|average|previously|prior|previous|earlier|last) (?:cohort|recipients?|applicants?|winners?)\b|\b(?:was|were|historically|had|for example|such as)\b/i.test(
      text,
    )
  )
    return 'review'
  if (
    !rule ||
    /\b(?:must attend|must bring|must submit|should attend|information for)\b/i.test(text)
  )
    return 'review'
  return 'condition'
}

// An instruction can refer to a date already given elsewhere without
// introducing a second, undated event.
export function deadlineReference(quote: string) {
  return (
    /\b(?:by|before|prior to|after|until)\s+(?:the\s+)?(?:(?:stated|published|application|submission|above)\s+)*(?:deadline|closing date|due date)\b/i.test(
      quote,
    ) &&
    !/\b(?:tbd|tba|unclear|unknown|not specified|not announced|to be (?:announced|confirmed))\b/i.test(
      quote,
    )
  )
}

export function localFindings(pages: PageData[], pageLines: string[][]) {
  const facts: Fact[] = []
  const warnings: string[] = []
  if (pages.some((page) => suspiciousLayout(page.text))) warnings.push('layout')
  pages.forEach((p, index) => {
    const seen = new Set<string>()
    let underEligibility = false
    let purposeNext = false
    for (const quote of pageLines[index]) {
      if (
        /^(?:eligibility(?: (?:criteria|requirements))?|who can apply|ብቁነት|የብቁነት መስፈርቶች)\s*[:?፡]?$/i.test(
          quote,
        )
      ) {
        underEligibility = true
        purposeNext = false
        continue
      }
      if (/^(?:overview|summary|purpose|አጠቃላይ እይታ|ዓላማ)[:፡]?$/i.test(quote)) {
        purposeNext = true
        underEligibility = false
        continue
      }
      const purpose = purposeNext && !section.test(quote) && !marker.test(quote)
      purposeNext = false
      if (section.test(quote) || (!marker.test(quote) && quote.length < 65 && /[:፡]$/.test(quote)))
        underEligibility = false
      if (seen.has(quote)) continue
      seen.add(quote)
      if (facts.length >= 150) {
        if (!warnings.includes('limit')) warnings.push('limit')
        break
      }
      const optional =
        /\b(optional|recommended|encouraged|may include|not (?:mandatory|required))\b|በፍላጎት|አማራጭ/i.test(
          quote,
        )
      const matches = readDates(quote)
      const uncertain =
        matches.some((date) => !validatedDate(date)) ||
        /\b(might|may be|unclear|possibly|not confirmed|if available|to be (announced|confirmed)|TBA|TBD|provisional|estimated|subject to change|do not|must not|not required|not eligible|except|unless|cancelled|extended from)\b|ሊሆን|አያስፈልግ|አይፈቀድም|አይችሉም|የለባቸውም|አይቀበልም/i.test(
          quote,
        ) ||
        quote.length > 800 ||
        (p.ocr && (p.confidence ?? 0) < 65)
      const add = (kind: Fact['kind'], value = quote, extra: Partial<Fact> = {}) =>
        facts.push({ kind, page: index + 1, quote, value, uncertain, optional, ...extra })
      for (const date of matches.slice(0, 6)) {
        const iso = validatedDate(date)
        add('date', date.original, { iso, uncertain: uncertain || !iso })
      }
      if (
        !matches.length &&
        !deadlineReference(quote) &&
        /\b(deadline|due date|closing date|interview date|exam date|next (?:week|month|friday)|within \d+ days)\b|ቀነ\s*ገደ[ብቡ]/i.test(
          quote,
        )
      )
        add('unclear', quote, { uncertain: true })
      const eligible =
        eligibilityContext(quote) !== 'background' &&
        ((underEligibility && marker.test(quote) && !matches.length) ||
          /\beligib(?:le|ility)\b|\b(C?GPA|grade point average|citizens?(?:hip)?|residents?|aged|(?:minimum|maximum) age|\d{1,2} years? old|enrolled|undergraduate students?|postgraduate students?|grade \d+ students?|(?:completed|passed|finished) grade \d+)\b|እድሜ|ዕድሜ|የ?\d{1,2}ኛ ክፍልን ያጠናቀቁ|ብቁ|አማካይ ውጤት|ዜጋ|ዜጎች|የ(?:መጀመሪያ|ሁለተኛ|ድኅረ ምረቃ)(?: ዲግሪ)? ተማሪ|የ?\d{1,2}ኛ ክፍል ተማሪ/i.test(
            quote,
          ) ||
          /\b(?:minimum|at least|cumulative|overall|weighted|aggregate|average)\b[^.!?]{0,65}\d+(?:\.\d+)?\s*%|\d+(?:\.\d+)?\s*%\s*(?:or higher|minimum|average)\b/i.test(
            quote,
          ))
      if (eligible) add('eligibility')
      else if (
        underEligibility &&
        !section.test(quote) &&
        !warnings.includes('eligibility-review')
      ) {
        warnings.push('eligibility-review')
      }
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
      else if (
        !eligible &&
        /\b(must|required to|need to|shall|mandatory)\b|መሆን አለባቸው|ያስፈልጋል/i.test(quote)
      )
        add('requirement')
      else if (
        !eligible &&
        uncertain &&
        !matches.length &&
        (facts.at(-1)?.quote !== quote || facts.at(-1)?.page !== index + 1)
      )
        add('unclear')
      if (
        !facts.some((f) => f.kind === 'purpose') &&
        (purpose ||
          /invites applications|pleased to announce|scholarship is (available|open)|purpose of|የሚያመለክት/i.test(
            quote,
          ))
      )
        add('purpose')
      if (/\bGPA\b/.test(quote) && !facts.some((f) => f.kind === 'term'))
        add('term', 'GPA', { note: 'Grade point average' })
    }
  })
  return { facts, warnings }
}

export function analyzeLocal(pages: PageData[], file?: File): Notice {
  const text = pages.map((p) => p.text).join('\n')
  const lang = detect(text)
  const pageLines = pages.map((p) => splitSentences(p.text, !file || p.ocr || !p.positions?.length))
  const lines = pageLines.flat()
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
    file?.name ||
    (lang === 'am' ? 'የተለጠፈ ማስታወቂያ' : 'Pasted notice')
  const { facts, warnings } = localFindings(pages, pageLines)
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
    ...(file ? { original: file } : { sourceKind: 'text' as const }),
    facts,
    checked: [],
    translations: [],
    warnings,
  }
}
