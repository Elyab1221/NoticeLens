import { z } from 'zod'
import { compact, normalizeDate, dateMatches } from '../analysis'
import type { Fact, Language } from '../types'
export const LanguageSchema = z.enum(['am', 'en'])
const Pages = z
  .array(z.string().max(120000))
  .min(1)
  .max(20)
  .refine((arr) => arr.join('').length <= 120000 && arr.some((s) => s.trim().length))
export const Input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('test') }).strict(),
  z.object({ action: z.literal('analyze'), pages: Pages, language: LanguageSchema }).strict(),
  z
    .object({
      action: z.literal('translate'),
      text: z.string().trim().min(1).max(12000),
      target: LanguageSchema,
    })
    .strict(),
  z
    .object({
      action: z.literal('ask'),
      question: z.string().trim().min(1).max(600),
      pages: Pages,
      language: LanguageSchema,
    })
    .strict(),
])
const Source = z.object({
  page: z.number().int().min(1).max(20),
  quote: z.string().min(3).max(1600),
})
const Extracted = Source.extend({
  kind: z.enum([
    'date',
    'institution',
    'purpose',
    'audience',
    'eligibility',
    'requirement',
    'document',
    'instruction',
    'term',
    'unclear',
  ]),
  value: z.string().min(1).max(1600),
  note: z.string().max(600),
  optional: z.boolean(),
  uncertain: z.boolean(),
})
export const Analysis = z.object({
  title: z.string().max(180),
  category: z.enum(['Scholarship', 'Admission', 'School', 'Application', 'Notice']),
  summary: z.string().min(1).max(1200),
  explanation: z.string().min(1).max(1800),
  facts: z.array(Extracted).max(100),
  missing: z.array(z.string().max(280)).max(8),
})
export const Answer = z.object({ answer: z.string().max(1200), sources: z.array(Source).max(6) })
export const CitedAnswer = z.object({
  answer: Answer.shape.answer,
  passageIds: z.array(z.number().int().positive()).max(6),
})

// The model selects evidence by ID. Quotes and page numbers come from the local text.
export function answerPassages(pages: string[]) {
  const passages: z.infer<typeof Source>[] = []
  pages.forEach((page, index) => {
    let text = compact(page)
    while (text.length >= 3) {
      let end = text.length
      if (end > 550) {
        const head = text.slice(0, 550)
        const boundary = Math.max(
          head.lastIndexOf('. '),
          head.lastIndexOf('። '),
          head.lastIndexOf('? '),
        )
        const space = head.lastIndexOf(' ')
        end = boundary >= 200 ? boundary + 1 : space >= 200 ? space : 550
        if (text.length - end < 4) end = text.length
      }
      passages.push({ page: index + 1, quote: text.slice(0, end) })
      text = text.slice(end).trimStart()
    }
  })
  return passages
}
export const Translation = z.object({ translated: z.string().min(1).max(24000) })
export type RequestData = z.infer<typeof Input>
export type Result = {
  title: string
  category: string
  summary: string
  explanation: string
  facts: Fact[]
  missing: string[]
  dropped: number
  language: Language
}
export class InvalidResponse extends Error {}
const numbers = (s: string): string[] => s.match(/\d+(?:[./:,–-]\d+)*%?/g) || []
function anchored(text: string, source: string) {
  const known = new Set(numbers(source))
  const names = text.match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,5}\b/g) || []
  const risky = text.match(/\b(?:USD|ETB|EUR|Birr|https?:\/\/\S+|[\w.+-]+@[\w.-]+)\b/gi) || []
  return (
    numbers(text).every((n) => known.has(n)) &&
    dateMatches(text).every((d) => source.includes(d)) &&
    [...names, ...risky].every((name) => source.toLowerCase().includes(name.toLowerCase()))
  )
}
export function validSource({ page, quote }: { page: number; quote: string }, pages: string[]) {
  return (
    !!pages[page - 1] &&
    compact(quote).length >= 3 &&
    compact(pages[page - 1]).includes(compact(quote))
  )
}
export function ground(raw: z.infer<typeof Analysis>, pages: string[], language: Language): Result {
  const source = compact(pages.join('\n'))
  if (!anchored(raw.summary + ' ' + raw.explanation, source)) throw new InvalidResponse()
  const facts: Fact[] = []
  for (const item of raw.facts) {
    const quote = compact(item.quote),
      value = compact(item.value)
    if (!validSource(item, pages) || !value || !quote.includes(value)) continue
    const { kind, page } = item
    if (kind === 'date' && !dateMatches(quote).includes(value)) continue
    const iso = kind === 'date' ? normalizeDate(value, quote) : undefined
    const optional =
      /optional|recommend(?:ed|ation only)|may include|not (?:required|mandatory)|encouraged|በፍላጎት|አማራጭ/i.test(
        quote,
      )
    const uncertain =
      item.uncertain ||
      kind === 'unclear' ||
      (kind === 'date' && (!iso || dateMatches(quote).length !== 1)) ||
      /must not|do not|except|unless|not eligible|cancelled|estimated|may be|አያስፈልግ/i.test(quote) ||
      (['instruction', 'requirement', 'document'].includes(kind) && item.optional !== optional)
    facts.push({
      kind,
      page,
      quote,
      value,
      optional,
      uncertain,
      iso,
      note: item.note && anchored(item.note, quote) ? item.note : undefined,
    })
  }
  return {
    title: source.includes(compact(raw.title)) ? compact(raw.title) : '',
    summary: raw.summary,
    category: raw.category,
    explanation: raw.explanation,
    facts,
    language,
    missing: raw.missing.filter((m) => anchored(m, source)),
    dropped: raw.facts.length - facts.length,
  }
}
export function checkTranslation(source: string, translated: string) {
  if (
    !translated.trim() ||
    numbers(source).sort().join('|') !== numbers(translated).sort().join('|') ||
    dateMatches(source).some((d) => !translated.includes(d)) ||
    (source.match(/(?:https?:\/\/|[\w.+-]+@)\S+/g) || []).some((x) => !translated.includes(x)) ||
    (
      source.match(
        /\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,4}(?=\s+(?:University|College|Institute|Foundation|School)\b)/g,
      ) || []
    ).some((n) => !translated.includes(n))
  )
    throw new InvalidResponse()
  return translated
}
export function checkAnswer(response: z.infer<typeof Answer>, pages: string[]) {
  if (response.sources.length === 0) return { answer: '', sources: [] }
  if (
    response.sources.some((s) => !validSource(s, pages)) ||
    !anchored(response.answer, response.sources.map((s) => s.quote).join(' '))
  )
    throw new InvalidResponse()
  return response
}
