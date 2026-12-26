export type Language = 'en' | 'am'
export type T = (english: string, amharic: string) => string
export type PageData = { text: string; ocr: boolean; confidence?: number; heading?: string }
export type Kind =
  | 'date'
  | 'institution'
  | 'eligibility'
  | 'requirement'
  | 'document'
  | 'instruction'
  | 'term'
  | 'unclear'
  | 'purpose'
  | 'audience'
export type Fact = {
  kind: Kind
  page: number
  quote: string
  value: string
  note?: string
  iso?: string
  optional?: boolean
  uncertain?: boolean
}
export type Translation = { original: string; translated: string; target: Language; page?: number }
export type Notice = {
  id: string
  title: string
  created: number
  updated?: number
  opportunity?: import('./opportunity').Opportunity
  category: string
  language: Language
  pages: PageData[]
  original?: File
  facts: Fact[]
  checked: string[]
  summary?: string
  explanation?: string
  translations: Translation[]
  provider?: string
  warnings?: string[]
}
export const keyOf = (fact: Fact) => [fact.page, fact.quote].join('|')
export function tasksOf(n: Notice) {
  const seen = new Set<string>()
  return n.facts.filter((f) => {
    const id = keyOf(f)
    if (!['requirement', 'document', 'instruction'].includes(f.kind) || seen.has(id) || f.uncertain)
      return false
    seen.add(id)
    return true
  })
}
export function sourceStatus(f: Fact, n: Notice, t: T) {
  return f.uncertain
    ? t('Needs review', 'ያረጋግጡ')
    : n.pages[f.page - 1]?.ocr
      ? t('OCR · check original', 'ከምስል የተነበበ · ያረጋግጡ')
      : t('Source matched', 'ከምንጩ ጋር ተዛምዷል')
}
