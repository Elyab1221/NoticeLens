export type Language = 'en' | 'am'
export type T = (english: string, amharic: string) => string
export type PageData = {
  text: string
  ocr: boolean
  confidence?: number
  heading?: string
  // Unjoined PDF lines, in reading order. Remains on this device.
  rawText?: string
  positions?: [offset: number, x: number, y: number][]
}
export type Kind =
  | 'date'
  | 'institution'
  | 'restriction'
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
export type Translation = {
  by?: 'student'
  original: string
  translated: string
  target: Language
  page?: number
}
export type Notice = {
  sourceKind?: 'text'
  id: string
  owner?: string
  localVersion?: number
  fingerprint?: string
  title: string
  created: number
  updated?: number
  research?: import('./research').WebSource[]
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
  omitted?: number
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
export { sourceStatus } from './evidence'

export function sourceReference(n: Notice, page: number, t: T) {
  return n.sourceKind === 'text'
    ? t('User-provided text', 'ተጠቃሚው ያስገባው ጽሑፍ')
    : t('Page', 'ገጽ') + ' ' + page
}
export function languageName(code: Language, t: T) {
  return code === 'am' ? t('Amharic', 'አማርኛ') : t('English', 'እንግሊዝኛ')
}

export function categoryName(category: string, t: T) {
  const names: Record<string, string> = {
    Scholarship: 'የትምህርት ዕድል',
    Admission: 'ቅበላ',
    Application: 'ማመልከቻ',
    School: 'ትምህርት ቤት',
    Notice: 'ማስታወቂያ',
  }
  return Object.hasOwn(names, category) ? t(category, names[category]) : category
}
export const dateLocale = (t: T) => t('en-GB', 'am-ET-u-ca-gregory')
