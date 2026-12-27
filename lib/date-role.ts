// Classify the clause attached to this date, independently of whether its
// calendar and source are reliable enough to schedule an alert.
export type DateRole =
  'opens' | 'deadline' | 'age' | 'published' | 'event' | 'exam' | 'interview' | 'other'

const age =
  /\b(?:age(?:d| limit| cut[- ]?off)?|date of birth|born|years? old|(?:must be|aged?) (?:under |over |at least )?\d{1,2})\b|እድሜ|ዕድሜ/i
const publication =
  /\b(?:publish(?:ed|ing)?|publication|issued|issued on|posted|announcement date|announced|release date|released)\b/i
const closingLabel =
  /\b(?:deadline|closing date|last (?:date|day)(?: (?:to (?:apply|register|submit)|for (?:applications?|registration|submission)))?|(?:application|registration|submission) cut[- ]?off(?: date)?|due(?: date)?|closes?)\b(?:\s+(?:is|was|falls|will be|has been (?:set|extended)|extended|set))?(?:\s+(?:on|by|at|to|for))?\s*[:–—-]?\s*$/i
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
    publication.test(prefix) &&
    !/\b(?:application|submission|registration) deadline\s*[:–-]?\s*$/i.test(prefix)
  )
    return 'published'
  if (
    /\b(?:opens?|opening|begins?|starting|starts?)\s*(?:date|on|by|from)?\s*[:–-]?\s*$|ይጀምራል|ይከፈታል/i.test(
      prefix,
    )
  )
    return 'opens'
  if (
    closingLabel.test(prefix) ||
    action.test(prefix) ||
    afterDate.test(right) ||
    amClosing.test(prefix) ||
    /^\s*(?:ድረስ|ይዘጋል|የመጨረሻ ቀን)/.test(right)
  )
    return 'deadline'
  if (/interview|ቃለ መጠይቅ|ቃለመጠይቅ/i.test(left)) return 'interview'
  if (/\bexam(?:ination)?s?\b|entrance test|ፈተና/i.test(left)) return 'exam'
  if (/\b(?:event|workshop|session|orientation|ceremony|meeting|webinar|training)\b/i.test(left))
    return 'event'
  if (index < 0 && /\b(?:deadline|due date|closing date)\b|ቀነ\s*ገደ[ብቡ]/i.test(text))
    return 'deadline'
  return 'other'
}
