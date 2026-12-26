import { readDates, validatedDate } from './calendar-dates'
import { z } from 'zod'
import { compact, dateMatches, normalizeDate, splitSentences } from './analysis'
import type { Notice } from './types'
import { institutionOf } from './opportunity'
import { support } from './evidence'

export function website(raw: string) {
  try {
    const u = new URL(raw)
    if (
      u.protocol !== 'https:' ||
      u.username ||
      u.password ||
      u.port ||
      !u.hostname.includes('.') ||
      /^(?:\d+\.)+\d+$|\.(?:internal|local|localhost)$/.test(u.hostname)
    )
      return
    return u.hostname.replace(/^www\./, '')
  } catch {
    return
  }
}
export const WebSource = z
  .object({
    id: z.string().regex(/^[a-zA-Z0-9-]{1,90}$/),
    url: z
      .string()
      .trim()
      .max(2048)
      .refine((v) => !!website(v)),
    title: z.string().trim().min(1).max(220),
    published: z
      .string()
      .refine((v) => !v || (/^\d{4}-\d\d-\d\d$/.test(v) && normalizeDate(v, v) === v)),
    added: z.number().int().positive(),
    text: z.string().trim().min(10).max(12000),
    origin: z.enum(['page', 'excerpt', 'document', 'provider-page']),
    type: z.enum(['provider', 'third-party', 'unsure']),
  })
  .strict()
export type WebSource = z.infer<typeof WebSource>
export const SourceList = z.array(WebSource).max(12)
export const sections = ['overview', 'eligibility', 'application', 'dates', 'updates'] as const
export type ReportSection = (typeof sections)[number]
export type Finding = {
  source: WebSource
  quote: string
  section: ReportSection
  inNotice: boolean
}
export function suggestedSearch(n: Notice) {
  const owner = institutionOf(n)
  const name = n.title === n.original?.name ? '' : n.title
  const year = n.facts.find((f) => f.kind === 'date' && f.iso)?.iso?.slice(0, 4)
  return [owner, name, year]
    .filter((v, i, a) => v && a.indexOf(v) === i)
    .join(' ')
    .replace(/\S+@\S+|https?:\S+|\+?\d[\d -]{7,}\d/gi, '')
    .trim()
    .slice(0, 200)
}
export function searchTargets(query: string) {
  return [
    'official announcement eligibility benefits',
    'how to apply documents official contact',
    'application deadline opening date updates',
  ].map((suffix) => {
    const text = compact(query + ' ' + suffix)
    return { text, url: 'https://www.google.com/search?q=' + encodeURIComponent(text) }
  })
}
export function sourceLines(source: WebSource) {
  // Each provider excerpt may contain a condition and several alternatives.
  // Never split the alternatives into independent conditions.
  return (
    source.origin === 'provider-page' ? source.text.split('\n') : splitSentences(source.text)
  ).filter((line) => line.length >= 4)
}
function sectionOf(q: string): ReportSection {
  if (
    /deadlin|application.*(?:clos|open)|admissions? (?:open|closed)|no open scholarships|registration.{0,18}\d|closing date|opening date|due date|interview|exam(?:ination)?\b|ቀነ\s*ገደ[ብቡ]|ይጀምራል|ፈተና/i.test(
      q,
    ) ||
    (dateMatches(q).length &&
      /apply|submit|registration|orientation|admission|announcement|programme?|results?|ይመዝገቡ|ያስገቡ|ምዝገባ/i.test(
        q,
      ))
  )
    return 'dates'
  if (
    /eligib|citizen|residen|qualif|must have|must meet|who can apply|level of study|personal circumstances|scholars have|academic|gpa|study level|grade \d+|enrolled|ዜጋ|መስፈርት|ብቁ|አማካይ ውጤት/i.test(
      q,
    )
  )
    return 'eligibility'
  if (
    /apply|application|submit|form\b|contact|@|website|documents?|upload|portal|reference letter|transcript|ይላኩ|ማመልከቻ|ሰነድ|ያቅርቡ/i.test(
      q,
    )
  )
    return 'application'
  if (
    /benefit|provider|university|college|scholarship|programme?|covers|tuition|grant|foundation|funded|ስኮላርሺፕ|ዩኒቨርሲቲ|ዕድል|ድጋፍ/i.test(
      q,
    )
  )
    return 'overview'
  return 'updates'
}
export function researchFindings(n: Notice): Finding[] {
  if (!n.research?.length) return []
  const text = compact(n.pages.map((p) => p.text).join(' ')).toLowerCase()
  return (n.research || []).flatMap((source) =>
    [...new Set(sourceLines(source))].slice(0, 120).map((quote) => ({
      quote,
      source,
      section: sectionOf(quote),
      inNotice: text.includes(quote.toLowerCase()),
    })),
  )
}
export function researchDates(n: Notice) {
  return researchFindings(n)
    .filter((f) => f.section === 'dates')
    .flatMap(({ quote, source }) => {
      const dates = readDates(quote)
      return dates.map((date) => ({
        original: date.original,
        source,
        quote,
        iso:
          dates.length === 1 &&
          !/tbc|tbd|may change|expected|provisional|cancelled|postponed|ተሰርዟል/i.test(quote)
            ? validatedDate(date)
            : undefined,
      }))
    })
}
// Only flag comparable explicit terms. Differences may refer to another cycle or track.
export function requirementDifferences(n: Notice) {
  const rules = [
    /(?:minimum (?:c?gpa)(?: of| is|:)?|c?gpa (?:of )?(?:at least|≥)|ቢያንስ)\s*(\d+(?:\.\d+)?)/i,
    /(?:must be|only|open to)\s+(undergraduate|postgraduate)\s+students?/i,
    /(?:must be|only|open to)\s+grade\s+(\d+)\s+students?/i,
    /(?:transcript|reference letter|personal statement)\s+is\s+(optional|required|mandatory)/i,
  ]
  const facts = n.facts.filter(
    (f) =>
      ['eligibility', 'document', 'requirement', 'restriction'].includes(f.kind) &&
      support(f, n) !== 'missing',
  )
  const findings = researchFindings(n)
  const result: { quote: string; finding: Finding }[] = []
  const seen = new Set<string>()
  for (const rule of rules) {
    const matches = facts
      .map((f) => ({ quote: f.quote, value: f.quote.match(rule)?.[1]?.toLowerCase() }))
      .filter((f) => f.value)
    for (const finding of findings) {
      const value = finding.quote.match(rule)?.[1]?.toLowerCase()
      if (!value) continue
      for (const match of matches) {
        if (value === match.value || Number(value) === Number(match.value)) continue
        if (rule === rules[3]) {
          const subject = /transcript|reference letter|personal statement/i
          if (
            match.quote.match(subject)?.[0].toLowerCase() !==
              finding.quote.match(subject)?.[0].toLowerCase() ||
            ![value, match.value].includes('optional')
          )
            continue
        }
        const key = match.quote + finding.source.id + finding.quote
        if (!seen.has(key)) result.push({ quote: match.quote, finding })
        seen.add(key)
        if (result.length >= 12) return result
      }
    }
  }
  return result
}
