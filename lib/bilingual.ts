import { detect, dateMatches, compact } from './analysis'

const terms = [
  ['eligibility', 'ብቁነት'],
  ['application deadline', 'የማመልከቻ ቀነ ገደብ'],
  ['deadline', 'ቀነ ገደብ'],
  ['academic transcript', 'የውጤት መግለጫ'],
  ['transcript', 'የውጤት መግለጫ'],
  ['recommendation letter', 'የምስክር ደብዳቤ'],
  ['letter of recommendation', 'የምስክር ደብዳቤ'],
  ['undergraduate', 'የመጀመሪያ ዲግሪ'],
  ['scholarship', 'የትምህርት ዕድል'],
  ['GPA', 'አማካይ ውጤት'],
  ['citizenship', 'ዜግነት'],
  ['application form', 'የማመልከቻ ቅጽ'],
  ['personal statement', 'የግል መግለጫ'],
  ['mandatory', 'አስፈላጊ'],
  ['optional', 'አማራጭ'],
  ['interview', 'ቃለ መጠይቅ'],
  ['entrance examination', 'የመግቢያ ፈተና'],
  ['school ID', 'የትምህርት ቤት መታወቂያ'],
  ['registration', 'ምዝገባ'],
  ['tuition', 'የትምህርት ክፍያ'],
  ['admission', 'ቅበላ'],
] as const
export function glossary(text: string) {
  const am = detect(text) === 'am'
  const lower = text.toLowerCase()
  const found: string[] = []
  return terms.filter((pair) => {
    const term = pair[am ? 1 : 0].toLowerCase()
    if (!lower.includes(term) || found.some((prev) => prev.includes(term))) return false
    found.push(term)
    return true
  })
}

// Only translate complete, recognized statements. Do not strip negations or rephrase
// unfamiliar conditions. A draft with an unknown sentence must be completed by a reader.
function translateLine(text: string) {
  const line = compact(text).replace(/[.።]$/, '')
  const date = dateMatches(line)[0]
  if (date) {
    const token = line.replace(date, '@')
    if (/^(?:the )?(?:application )?deadline(?: is|:)? @$/i.test(token))
      return 'ቀነ ገደቡ ' + date + ' ነው።'
    if (/^applications open (?:on )?@$/i.test(token)) return 'ማመልከቻ መቀበል በ' + date + ' ይጀምራል።'
    if (/^examination (?:is )?on @$/i.test(token)) return 'ፈተናው በ' + date + ' ይሰጣል።'
    if (/^interview (?:is )?on @$/i.test(token)) return 'ቃለ መጠይቁ በ' + date + ' ይካሄዳል።'
    if (/^እስከ @ ድረስ ይመዝገቡ$/.test(token)) return 'Register by ' + date + '.'
    if (/^(?:የመጨረሻ ቀን|ቀነ ገደቡ) @ ነው$/.test(token)) return 'The deadline is ' + date + '.'
  }
  const min = line.match(
    /^(?:(?:students|applicants) must have a )?minimum GPA(?: of|:)? (\d+(?:\.\d+)?)$/i,
  )
  if (min) return 'የሚያስፈልገው ዝቅተኛ አማካይ ውጤት ' + min[1] + ' ነው።'
  const am = line.match(/^የሚያስፈልገው ዝቅተኛ አማካይ ውጤት (\d+(?:\.\d+)?) ነው$/)
  if (am) return 'Minimum GPA: ' + am[1] + '.'
  const pairs = [
    ['Applicants must be Ethiopian citizens', 'አመልካቾች የኢትዮጵያ ዜጎች መሆን አለባቸው'],
    ['Applicants must be undergraduate students', 'አመልካቾች የመጀመሪያ ዲግሪ ተማሪዎች መሆን አለባቸው'],
    ['A personal statement is optional', 'የግል መግለጫ ማቅረብ በፍላጎት ነው'],
    ['Submit your transcript and a recommendation letter', 'የውጤት መግለጫዎንና የምስክር ደብዳቤ ያቅርቡ'],
    ['Students must bring their ID', 'ተማሪዎች መታወቂያ ይዘው ይምጡ'],
    ['Submit your transcript', 'የውጤት መግለጫዎን ያቅርቡ'],
    ['Attach your school transcript', 'የትምህርት ቤት የውጤት መግለጫዎን ያያይዙ'],
    ['Applicants must not submit two forms', 'አመልካቾች ሁለት ቅጾች ማስገባት የለባቸውም'],
    ['Interview date to be confirmed', 'የቃለ መጠይቁ ቀን ገና አልተረጋገጠም'],
  ]
  for (const [en, am] of pairs) {
    if (line.toLowerCase() === en.toLowerCase()) return am + '።'
    if (line === am) return en + '.'
  }
}
export function localDraft(source: string) {
  const lines = source.split(/\n+/).filter((x) => x.trim())
  if (!lines.length || lines.length > 100) return ''
  const output = lines.map(translateLine)
  return output.every(Boolean) ? output.join('\n') : ''
}
export function validateTranslation(original: string, translated: string) {
  const tokens = (s: string) =>
    s
      .match(/\d+(?:[./:,–-]\d+)*%?|[፩-፼]+/g)
      ?.sort()
      .join('|') || ''
  const names =
    original.match(
      /\b(?:[A-Z][\p{L}’'-]+(?: (?:of|and))? ){1,5}(?:University|College|Institute|Foundation|School)\b|[\u1200-\u135a]+ (?:ዩኒቨርሲቲ|ኮሌጅ|ትምህርት ቤት)|https?:\/\/\S+|[\w.+-]+@[\w.-]+/gu,
    ) || []
  if (
    !translated.trim() ||
    translated.trim() === original.trim() ||
    tokens(original) !== tokens(translated) ||
    [...dateMatches(original), ...names].some((x) => !translated.includes(x))
  )
    throw Error('translation')
  return translated.trim()
}
