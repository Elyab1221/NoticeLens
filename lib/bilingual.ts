import { detect, dateMatches, compact, isInstitutionHeading } from './analysis'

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
  ['postgraduate', 'የድኅረ ምረቃ'],
  ['proof of enrollment', 'የምዝገባ ማረጋገጫ'],
  ['application fee', 'የማመልከቻ ክፍያ'],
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
  // Copy a standalone institution heading verbatim in a translated section.
  if (isInstitutionHeading(compact(text))) return compact(text)
  const found = dateMatches(line)[0]
  const era = found && line.slice(line.indexOf(found) + found.length).match(/^\s*ዓ\.?ም\.?/)?.[0]
  const date = found && found + (era || '')
  if (date) {
    const token = line.replace(date, '@')
    if (/^(?:the )?(?:application )?deadline(?: is|:)? @$/i.test(token))
      return 'ቀነ ገደቡ ' + date + ' ነው።'
    if (/^(?:please )?(?:apply|submit your application) by @$/i.test(token))
      return 'ማመልከቻዎን እስከ ' + date + ' ድረስ ያስገቡ።'
    if (/^ማመልከቻዎን እስከ @ ድረስ ያስገቡ$/.test(token)) return 'Submit your application by ' + date + '.'
    if (/^(?:please )?register by @$/i.test(token)) return 'እስከ ' + date + ' ድረስ ይመዝገቡ።'
    if (/^applications close (?:on )?@$/i.test(token)) return 'ማመልከቻ መቀበል በ' + date + ' ይጠናቀቃል።'
    if (/^ማመልከቻ መቀበል በ@ ይጠናቀቃል$/.test(token)) return 'Applications close on ' + date + '.'
    if (/^ቃለ መጠይቁ በ@ ይካሄዳል$/.test(token)) return 'The interview is on ' + date + '.'
    if (/^applications open (?:on )?@$/i.test(token)) return 'ማመልከቻ መቀበል በ' + date + ' ይጀምራል።'
    if (/^(?:the )?exam(?:ination)? (?:is )?on @$/i.test(token)) return 'ፈተናው በ' + date + ' ይሰጣል።'
    if (/^(?:the )?interview (?:is )?on @$/i.test(token)) return 'ቃለ መጠይቁ በ' + date + ' ይካሄዳል።'
    if (/^እስከ @ ድረስ ይመዝገቡ$/.test(token)) return 'Register by ' + date + '.'
    if (/^(?:የመጨረሻ ቀን|ቀነ ገደቡ|የማመልከቻ ቀነ ገደቡ) @ ነው$/.test(token))
      return 'The deadline is ' + date + '.'
    if (/^ማመልከቻ መቀበል በ@ ይጀምራል$/.test(token)) return 'Applications open on ' + date + '.'
    if (/^ፈተናው በ@ ይሰጣል$/.test(token)) return 'The exam is on ' + date + '.'
  }
  const min = line.match(
    /^(?:(?:students|applicants) must have a )?minimum GPA(?: of|:)? (\d+(?:\.\d+)?)$/i,
  )
  if (min) return 'የሚያስፈልገው ዝቅተኛ አማካይ ውጤት ' + min[1] + ' ነው።'
  const am = line.match(/^የሚያስፈልገው ዝቅተኛ አማካይ ውጤት (\d+(?:\.\d+)?) ነው$/)
  if (am) return 'Minimum GPA: ' + am[1] + '.'
  const gpa = line.match(/^አመልካቾች ቢያንስ (\d+(?:\.\d+)?) አማካይ ውጤት ሊኖራቸው ይገባል$/)
  if (gpa) return 'Applicants must have a minimum GPA of ' + gpa[1] + '.'
  const school = line.match(/^Applicants must be Grade ([1-9]|1[0-2]) students$/i)
  if (school) return 'አመልካቾች የ' + school[1] + 'ኛ ክፍል ተማሪዎች መሆን አለባቸው።'
  const amSchool = line.match(/^አመልካቾች የ([1-9]|1[0-2])ኛ ክፍል ተማሪዎች መሆን አለባቸው$/)
  if (amSchool) return 'Applicants must be Grade ' + amSchool[1] + ' students.'
  const finished = line.match(/^Applicants must have (?:completed|finished) Grade ([1-9]|1[0-2])$/i)
  if (finished) return 'አመልካቾች ' + finished[1] + 'ኛ ክፍልን ያጠናቀቁ መሆን አለባቸው።'
  const amFinished = line.match(/^አመልካቾች ([1-9]|1[0-2])ኛ ክፍልን ያጠናቀቁ መሆን አለባቸው$/)
  if (amFinished) return 'Applicants must have completed Grade ' + amFinished[1] + '.'
  const pairs = [
    ['Eligibility criteria', 'የብቁነት መስፈርቶች'],
    ['Required documents', 'የሚያስፈልጉ ሰነዶች'],
    ['Application instructions', 'የማመልከቻ መመሪያዎች'],
    ['Undergraduate admission notice', 'የመጀመሪያ ዲግሪ ቅበላ ማስታወቂያ'],
    ['Applicants must be enrolled full-time', 'አመልካቾች የሙሉ ጊዜ ተማሪዎች መሆን አለባቸው'],
    ['Apply online', 'በበይነመረብ ያመልክቱ'],
    ['Submit your application online', 'ማመልከቻዎን በበይነመረብ ያስገቡ'],
    ['A transcript is required', 'የውጤት መግለጫ ያስፈልጋል'],
    ['Attach a copy of your ID', 'የመታወቂያዎን ቅጂ ያያይዙ'],
    ['A personal statement is required', 'የግል መግለጫ ያስፈልጋል'],
    ['Only one application is allowed', 'አንድ ማመልከቻ ብቻ ማቅረብ ይፈቀዳል'],
    ['Scholarship announcement', 'የትምህርት ዕድል ማስታወቂያ'],
    ['University Scholarship Notice', 'የዩኒቨርሲቲ የትምህርት ዕድል ማስታወቂያ'],
    ['School announcement', 'የትምህርት ቤት ማስታወቂያ'],
    ['University admission notice', 'የዩኒቨርሲቲ ቅበላ ማስታወቂያ'],
    ['Applicants must be postgraduate students', 'አመልካቾች የድኅረ ምረቃ ተማሪዎች መሆን አለባቸው'],
    ['Applications are free', 'ማመልከት ከክፍያ ነፃ ነው'],
    ['There is no application fee', 'የማመልከቻ ክፍያ የለም'],
    ['Complete the application form', 'የማመልከቻ ቅጹን ይሙሉ'],
    ['Submit the completed application form', 'የሞሉትን የማመልከቻ ቅጽ ያስገቡ'],
    ['Submit a recommendation letter', 'የምስክር ደብዳቤ ያቅርቡ'],
    ['A recommendation letter is required', 'የምስክር ደብዳቤ ያስፈልጋል'],
    ['A recommendation letter is optional', 'የምስክር ደብዳቤ ማቅረብ በፍላጎት ነው'],
    ['Late applications will not be accepted', 'ጊዜው ካለፈ በኋላ የሚቀርቡ ማመልከቻዎች ተቀባይነት አይኖራቸውም'],
    ['Bring your student ID', 'የተማሪ መታወቂያዎን ይዘው ይምጡ'],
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
  return output.every(Boolean) && output.some((line, i) => line !== compact(lines[i]))
    ? output.join('\n')
    : ''
}
export function validateTranslation(original: string, translated: string) {
  const tokens = (s: string) =>
    s
      .match(/\d+(?:[./:,–-]\d+)*%?|[፩-፼]+/g)
      ?.sort()
      .join('|') || ''
  const names =
    original.match(
      /\b(?:University|Ministry|College|Institute) of [A-Z][\p{L}’'-]+(?: (?:and |of )?[A-Z][\p{L}’'-]+){0,4}\b|\b(?:[A-Z][\p{L}’'-]+(?: (?:of|and))? ){1,5}(?:University|College|Institute|Foundation|School)\b|(?<![\u1200-\u135a])[\u1200-\u135a]+ (?:ዩኒቨርሲቲ|ኮሌጅ|ትምህርት ቤት)|https?:\/\/\S+|(?<![\w.+-])[\w.+-]+@[\w.-]+/gu,
    ) || []
  if (
    !translated.trim() ||
    translated.trim() === original.trim() ||
    tokens(original) !== tokens(translated) ||
    (original.match(/ዓ\.?ም\.?/g) || []).length !== (translated.match(/ዓ\.?ም\.?/g) || []).length ||
    (original.match(/(?<![a-z])[EG]\.?C\.?(?![a-z])/gi) || []).some(
      (x) => !translated.includes(x),
    ) ||
    [
      ...dateMatches(original),
      ...names,
      ...original.split('\n').map(compact).filter(isInstitutionHeading),
    ].some((x) => !translated.includes(x))
  )
    throw Error('translation')
  return translated.trim()
}
