import { compact, eligibilityContext } from './analysis'
import { findingId, locate } from './passage'
import { keyOf, type Fact, type Notice, type T } from './types'

export type Criterion = {
  key: string
  fact: Fact
  condition: string
  field: 'gpa' | 'percent' | 'level' | 'grade' | 'statement'
  expected?: string
  review: boolean
}
export type Assessment = 'meets' | 'fails' | 'unknown'
export type ResponseItem = { key: string; value: string }

export const resultLabel = (status: Assessment, t: T) =>
  status === 'meets'
    ? t('Meets requirement', 'መስፈርቱን ያሟላል')
    : status === 'fails'
      ? t('Does not meet requirement', 'መስፈርቱን አያሟላም')
      : t('Cannot determine', 'መወሰን አይቻልም')

const minimum =
  /(?:\b(?:minimum|min\.?|at least)\s+(?:c?gpa|grade point average)(?:\s+(?:of|is))?[\s:≥]*|(?:\bc?gpa\b|አማካይ ውጤት)\s*(?:of\s*)?(?:(?:must be|is)\s*)?(?:at least|minimum(?: of)?|≥|>=|ቢያንስ)\s*|ዝቅተኛ አማካይ ውጤት\s*[:፡]?\s*|ቢያንስ\s*(?=\d+(?:\.\d+)?\s*አማካይ ውጤት))(\d+(?:\.\d+)?)(?![\d.]\d)(?:\s*አማካይ ውጤት)?/i
const graduate = /\b(undergraduate|postgraduate)\s+(?:students?|program(?:me)?s?|degree)\b/i
const grade = /\bgrade\s+(\d{1,2})\s+(?:students?|learners?)\b/i
const nationality =
  /\b(?:Ethiopian citizen(?:ship|s)?|citizens? of Ethiopia)\b|የኢትዮጵያ (?:ዜጋ(?:ዎች)?|ዜጎች)/i
const enrollment = /\bfull[- ]time\b/i
const exception =
  /\b(?:unless|except|not|no|neither|either|or|waiv\w*|equivalent|if|depending|may|former|preference|preferred|recommended|optional|conditional|usually|but)\b|ወይም|በስተቀር|አይደለ|አይችሉ|ካልሆነ|ቅድሚያ|ከሆነ|በቀር|ይመረጣል/i

// A list of places is one residency question. Keep alternatives between
// different conditions, waivers and exceptions in manual review.
const residenceList =
  /^(?:[-•*] |\d+[.)] )?(?:[Aa]pplicants? )?[Mm]ust (?:reside in|be (?:a resident|residents) of) (?:[A-Z][\p{L}'’-]+(?: [A-Z][\p{L}'’-]+){0,3}, )*[A-Z][\p{L}'’-]+(?: [A-Z][\p{L}'’-]+){0,3},? or [A-Z][\p{L}'’-]+(?: [A-Z][\p{L}'’-]+){0,3}(?: at the time of application)?\.?$/u

// Match the full published sentence, never a model's paraphrase or the student's question.
// Conditions without a safe comparison stay visible for manual review.
export function criteriaFor(n: Notice) {
  const list = new Map<string, Criterion>()
  const seen = new Set<string>()
  for (const f of n.facts) {
    if (f.kind !== 'eligibility') continue
    const identity = findingId(f, n.pages)
    if (seen.has(identity)) continue
    seen.add(identity)
    const text = compact(f.quote)
    const page = n.pages[f.page - 1]
    if (!locate(page, text)) continue
    const context = eligibilityContext(text)
    if (context === 'background') continue
    const review = !!(
      context === 'review' ||
      f.uncertain ||
      f.optional ||
      page.ocr ||
      (exception.test(text) && !residenceList.test(text)) ||
      text.endsWith('?') ||
      /^(eligibility|who can apply|ብቁነት)\s*:?$/i.test(text)
    )
    const add = (
      field: Criterion['field'],
      condition: string,
      expected?: string,
      ambiguous = review,
    ) => {
      const key = keyOf(f) + '|' + field + '|' + condition
      list.set(key, { key, field, fact: f, condition, expected, review: ambiguous })
    }
    // A range of target grades is not a single grade requirement. Preserve
    // the whole passage instead of extracting the final grade in isolation.
    if (/\bgrades?\s+\d{1,2}\s*(?:and|or|to|[-–,])\s*(?:grade\s*)?\d{1,2}\b/i.test(text)) {
      add('statement', text, undefined, true)
      continue
    }
    const average = text.match(
      /\b(?:minimum|at least)\s+(?:(?:overall|cumulative|weighted|aggregate)\s+)?(?:average|percentage|score)(?:\s+(?:of|is))?[\s:≥]*(\d{1,3}(?:\.\d+)?)\s*%/i,
    )
    if (average) {
      add(
        'percent',
        text,
        average[1],
        review ||
          +average[1] > 100 ||
          text.split('%').length !== 2 ||
          /\b(?:each|separately|must also|and (?:be|have|hold|submit|must|require)|citizens?|gpa|aged)\b/i.test(
            text,
          ),
      )
      continue
    }
    const before = list.size
    const gpa = text.match(minimum)
    if (gpa && /gpa\b|grade point average|አማካይ ውጤት/i.test(text)) {
      const multiple = (text.match(/(?:c?gpa\b|አማካይ ውጤት)/gi)?.length ?? 0) > 1
      add(
        'gpa',
        gpa[0],
        gpa[1],
        review ||
          multiple ||
          /\b(?:alternative|varies|at most|maximum|higher than|less than)\b|ከፍተኛ|ከ.+በታች/i.test(
            text,
          ) ||
          /\d,\d|\d\.\d+\.\d/.test(text) ||
          +gpa[1] > 100 ||
          /[%–]|(?:\d)\s*(?:-|to)\s*\d/i.test(text),
      )
    }
    const degree = text.match(graduate)
    if (
      degree &&
      /\b(must be|only|open to|enrolled|current|eligible|applicants? (?:are|shall be))\b/i.test(
        text,
      ) &&
      !/\b(completed?|graduated?|hold|earned|obtained|finished|admitted|admission)\b/i.test(text)
    )
      add('level', degree[0], degree[1].toLowerCase())
    const amDegree = text.match(/የ(መጀመሪያ|ሁለተኛ|ድኅረ ምረቃ)(?: ዲግሪ)? ተማሪ(?:ዎች)?/)
    if (amDegree && /መሆን አለ|ብቻ|የሚማሩ/.test(text) && !/ያጠናቀቁ|ምሩቃን|የተመረቁ/.test(text))
      add('level', amDegree[0], amDegree[1] === 'መጀመሪያ' ? 'undergraduate' : 'postgraduate')
    const school = text.match(grade) || text.match(/የ?(\d{1,2})ኛ ክፍል ተማሪ(?:ዎች)?/)
    if (
      school &&
      +school[1] >= 1 &&
      +school[1] <= 12 &&
      !/ያጠናቀቁ|ያለፉ|እና ከዚያ በላይ/.test(text) &&
      !/\b(completed?|graduated?|passed|former|above|below)\b/i.test(text)
    )
      add('grade', school[0], school[1])
    const citizen = text.match(nationality)
    if (citizen)
      add(
        'statement',
        citizen[0],
        undefined,
        review || /\b(?:non[- ]|parents?|guardians?|dual|spouse)\b|ወላጅ/i.test(text),
      )
    const fullTime = text.match(enrollment)
    if (fullTime && degree && /\benrolled\b/i.test(text)) add('statement', fullTime[0])
    // A compound or unfamiliar condition needs a separate check of the entire clause.
    const same = Array.from(list.values()).filter((c) => keyOf(c.fact) === keyOf(f))
    const clauses = text.split(/\s+(?:and|with|also|እና)\s+/i)
    const extra =
      clauses.length > 1 &&
      clauses.some(
        (part) =>
          !same.some((c) => part.includes(c.condition)) &&
          !/^(?:a )?\d+(?:\.\d+)? (?:point )?scale\b/i.test(part),
      )
    const specific = compact(f.value)
    const separate =
      specific.length > 3 &&
      text.includes(specific) &&
      specific !== text &&
      !same.some((c) => c.condition.includes(specific) || specific.includes(c.condition))
    if (
      separate ||
      !same.length ||
      (list.size > before && (extra || /\bEthiopian students\b/i.test(text)))
    ) {
      const condition = separate ? specific : text
      add(
        'statement',
        condition,
        undefined,
        review || (/\b(?:gpa|grade point average)\b|አማካይ ውጤት/i.test(condition) && !gpa),
      )
    }
  }
  const criteria = Array.from(list.values())
  // Different published thresholds can apply to different cohorts. Never pick one silently.
  for (const field of ['gpa', 'level', 'grade', 'percent']) {
    const group = criteria.filter((c) => c.field === field)
    if (new Set(group.map((c) => c.expected)).size > 1) group.forEach((c) => (c.review = true))
  }
  // Keep stored response keys and comparison thresholds stable. Display
  // the complete published condition, including the scale and alternatives.
  for (const c of criteria) if (c.field === 'gpa') c.condition = compact(c.fact.quote)
  return criteria
}
export function compare(c: Criterion, input?: string): Assessment {
  if (!input || c.review) return 'unknown'
  if (c.field === 'statement')
    return input === 'yes' ? 'meets' : input === 'no' ? 'fails' : 'unknown'
  if (!c.expected) return 'unknown'
  if (c.field === 'level')
    return ['undergraduate', 'postgraduate', 'school', 'none'].includes(input)
      ? input === c.expected
        ? 'meets'
        : 'fails'
      : 'unknown'
  if (c.field === 'grade')
    return /^(?:[1-9]|1[0-2])$/.test(input)
      ? +input === +c.expected
        ? 'meets'
        : 'fails'
      : 'unknown'
  if (c.field === 'percent')
    return /^\d{1,3}(?:\.\d{1,4})?$/.test(input) && +input <= 100
      ? +input >= +c.expected
        ? 'meets'
        : 'fails'
      : 'unknown'
  const scale = c.fact.quote.match(
    /(?:out of|on (?:a )?|\/)\s*(\d+(?:\.\d+)?)(?:\s*(?:point|scale)\b|(?=\s|[.,;]|$))/i,
  )
  if (!scale && +c.expected <= 4 && +input > 5) return 'unknown'
  if (scale && (+input > +scale[1] || +c.expected > +scale[1])) return 'unknown'
  if (!/^\d{1,3}(\.\d{1,4})?$/.test(input) || +input > 100) return 'unknown'
  return +input >= +c.expected ? 'meets' : 'fails'
}

export function assessment(n: Notice) {
  const criteria = criteriaFor(n)
  const entries = new Map(n.opportunity?.responses?.map((r) => [r.key, r.value]))
  const results = criteria.map((c) => compare(c, entries.get(c.key)))
  return {
    total: results.length,
    meets: results.filter((s) => s === 'meets').length,
    fails: results.filter((s) => s === 'fails').length,
    unknown: results.filter((s) => s === 'unknown').length,
    entered: criteria.some((c) => entries.has(c.key)),
  }
}
