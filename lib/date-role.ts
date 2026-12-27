// Classify the clause attached to this date, independently of whether its
// calendar and source are reliable enough to schedule an alert.
export type DateRole =
  | 'opens'
  | 'deadline'
  | 'age'
  | 'published'
  | 'eligibility'
  | 'results'
  | 'event'
  | 'exam'
  | 'interview'
  | 'registration'
  | 'submission'
  | 'orientation'
  | 'other'

const age =
  /\b(?:age(?:d| limit| cut[- ]?off)?|date of birth|born|years? old|(?:must be|aged?) (?:under |over |at least )?\d{1,2})\b|እድሜ|ዕድሜ/i
const publication =
  /\b(?:publish(?:ed|ing)?|publication|date of issue|issue date|issued|posted|announcement date|announced|release date|released)\b/i
const closingLabel =
  /\b(?:deadline(?: for (?:applications?|registration|(?:document )?submission))?|closing date|last (?:date|day)(?: (?:to (?:apply|register|submit)|for (?:applications?|registration|submission)))?|(?:application|registration|submission) cut[- ]?off(?: date)?|due(?: date)?|closes?)\b(?:\s+(?:is|was|falls|will be|has been (?:set|extended)|extended|set))?(?:\s+(?:on|by|at|to|for))?\s*[:–—-]?\s*$/i
const action =
  /\b(?:apply|submit(?:ted)?|send|upload|return|deliver(?:ed)?|received?|register|complete(?:d)?|pay|file|enrol[l]?|provide|applications?|registration|accept(?:ed)?)\b[^;!?]{0,130}\b(?:by|before|until|no later than)\s*[:–—-]?\s*$/i
const afterDate =
  /^\s*(?:(?:[,–—:-]\s*)|(?:is|marks|will be)\s+(?:the )?)(?:final |application |submission |registration )*(?:deadline|closing date|last day to apply)\b(?=$|[.,;!?]|\s+(?:for|at|to|by)\b)/i
const amClosing = /(?:ቀነ\s*ገደ[ብቡ]|የመጨረሻ(?:ው)?(?: ቀን)?|እስከ)\s*[:፡–-]?\s*$/

export function dateRole(text: string, original = ''): DateRole {
  const index = original ? text.indexOf(original) : -1
  const left = (index < 0 ? text : text.slice(0, index))
    .split(/[;፤\n]/)
    .at(-1)!
    .trim()
  const right = index < 0 ? '' : text.slice(index + original.length)
  const prefix = left
    .replace(/\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),?\s*$/i, '')
    .trimEnd()
  if (
    age.test(prefix) ||
    /^\s*[-–—:(]?\s*(?:is the )?(?:age (?:cut[- ]?off|limit)|date of birth)\b/i.test(right)
  )
    return 'age'
  if (
    /\b(?:eligibility (?:cut[- ]?off|as of|date|assessed)|must (?:already )?(?:have (?:graduated|completed)|hold|be enrolled) (?:by|on|as of))\b/i.test(
      prefix,
    )
  )
    return 'eligibility'
  if (
    /\b(?:(?:shortlist|selection|admission|result|award)(?:s|ed)? (?:notification|announcement|release)|results? (?:will be )?(?:published|announced|posted))\b/i.test(
      prefix,
    )
  )
    return 'results'
  if (
    publication.test(prefix) &&
    !/\b(?:application|submission|registration) deadline\s*[:–-]?\s*$/i.test(prefix)
  )
    return 'published'
  if (
    closingLabel.test(prefix) ||
    action.test(prefix) ||
    afterDate.test(right) ||
    amClosing.test(prefix) ||
    /^\s*(?:ድረስ|ይዘጋል|የመጨረሻ ቀን)/.test(right)
  )
    return 'deadline'
  const event = left + ' ' + (right.match(/^\s*(?:[-:–—,]|\bis\b)\s*[^;.!?\n]{1,65}/i)?.[0] || '')
  if (/\binterviews?\b|ቃለ\s*መጠይቅ/i.test(event)) return 'interview'
  if (/\bexam(?:ination)?s?\b|entrance test|ፈተና/i.test(event)) return 'exam'
  if (/\borientation\b|ገለጻ|ገለፃ/i.test(event)) return 'orientation'
  if (
    /\b(?:opens?|opening|begins?|starting|starts?)\s*(?:date|on|by|from)?\s*[:–-]?\s*$|ይጀምራል|ይከፈታል/i.test(
      prefix,
    )
  )
    return 'opens'
  if (/\b(?:registration|register|enroll?ment)\b|ምዝገባ/i.test(event)) return 'registration'
  if (/\b(?:submission|submit|hand in|document collection)\b|ሰነድ ማስገቢያ/i.test(event))
    return 'submission'
  if (
    /\b(?:event|workshop|session|ceremony|meeting|webinar|training|appointment|conference|presentation|induction|assessment|audition|information day|classes|semester|results? day|briefing|placement test|open day|start of classes|entrance test|enrolment day|graduation|campus visit|defen[cs]e)\b|ስብሰባ/i.test(
      event,
    )
  )
    return 'event'
  if (index < 0 && /\b(?:deadline|due date|closing date)\b|ቀነ\s*ገደ[ብቡ]/i.test(text))
    return 'deadline'
  return 'other'
}

// Separate independently named cutoffs and activities even if the day
// and time coincide. Never put document text in an identifier or UID.
export function eventType(role: DateRole, quote: string) {
  if (role === 'deadline') {
    if (/\b(?:registration|enrolment|enrollment|register)\b|ምዝገባ/i.test(quote))
      return 'registration-deadline'
    if (/\b(?:document submission|submission of documents|supporting documents?)\b/i.test(quote))
      return 'documents-deadline'
    if (/\b(?:payments?|fees?|tuition)\b/i.test(quote)) return 'payment-deadline'
  }
  if (role === 'event') {
    const category = quote.match(
      /\b(workshop|session|ceremony|meeting|webinar|training|appointment|conference|presentation|induction|assessment|audition|briefing|graduation)\b/i,
    )
    if (category) return category[0].toLowerCase()
  }
  return role
}
