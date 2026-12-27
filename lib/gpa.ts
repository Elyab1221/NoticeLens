import type { Assessment } from './eligibility'

export type GpaRule = { scale?: string; exam?: string }
export type GpaAnswer = { score: string; maximum: string; exam: string }

// Only an explicitly named, quantified exam can be evaluated as a second route.
// Other alternatives, exemptions and multiple thresholds stay in manual review.
const examAfter =
  /\s+or\s+(?:(?:an?\s+)?equivalent\s+)?(?:at least\s+)?(\d{1,3}(?:\.\d{1,4})?)\s*%\s+(?:national\s+|entrance\s+|school[- ]leaving\s+)?exam(?:ination)?\s+(?:score|mark|result)\s*[.;]?\s*$/i
const examBefore =
  /\s+or\s+(?:(?:an?\s+)?equivalent\s+)?(?:national\s+|entrance\s+|school[- ]leaving\s+)?exam(?:ination)?\s+(?:score|mark|result)\s+(?:of\s+)?(?:at least\s+)?(\d{1,3}(?:\.\d{1,4})?)\s*%\s*[.;]?\s*$/i
const denominator =
  /^\s*\(?\s*(?:\/\s*|out of\s+|on\s+(?:a\s+)?)(\d{1,3}(?:\.\d{1,4})?)(?:[ -]*(?:point|pt)s?)?(?:\s+scale)?\)?(?=$|[\s,.;:።])/i
const numeric = (s: string) => /^\d{1,3}(?:\.\d{1,4})?$/.test(s) && Number(s) <= 100

export function parseGpaRule(text: string, match: RegExpMatchArray) {
  const alternative = text.match(examAfter) ?? text.match(examBefore)
  const primary = alternative ? text.slice(0, alternative.index) : text
  const tail = primary.slice((match.index ?? 0) + match[0].length)
  const fraction = tail.match(denominator)
  const rest = tail.slice(fraction?.[0].length ?? 0)
  const scale = fraction?.[1]
  const exam = alternative?.[1]
  const invalid =
    !numeric(match[1]) ||
    (exam !== undefined && !numeric(exam)) ||
    (scale !== undefined && (!numeric(scale) || +scale <= 0 || +match[1] > +scale)) ||
    /^(?:\s*[(]?\s*(?:\/|out of\b|on (?:a )?\d)|[.,]\d|\.[a-z])|(?:\bscale\b|\/|%)/i.test(rest) ||
    /\b(?:alternative|varies|at most|maximum|higher than|less than)\b|ከፍተኛ|ከ.+በታች/i.test(primary) ||
    /\d,\d|\d\.\d+\.\d|[%–]|(?:\d)\s*(?:-|to)\s*\d/i.test(primary)
  return { primary, rule: { scale, exam }, invalid }
}

// Preserve the existing string response and sync format. A bare number is
// meaningful only when the prompt explicitly specifies the transcript scale.
export function gpaAnswer(value: string): GpaAnswer {
  const [score = '', maximum = '', exam = ''] = value.split('|')
  return { score, maximum, exam }
}
export function saveGpa({ score, maximum, exam }: GpaAnswer) {
  return [score, maximum, exam].join('|').replace(/\|+$/, '')
}
export function checkGpa(rule: GpaRule, minimum: string, value: string) {
  const { score, maximum, exam } = gpaAnswer(value)
  const scale = rule.scale || maximum
  const incompatible = maximum === 'other' || !!(maximum && rule.scale && +maximum !== +rule.scale)
  const invalidScale = !!scale && (!numeric(scale) || +scale <= 0 || +minimum > +scale)
  const invalidScore = !!score && (!numeric(score) || (!!scale && +score > +scale))
  const invalidExam = !!exam && (!rule.exam || !numeric(exam))
  const invalid =
    value.split('|').length > 3 ||
    !numeric(minimum) ||
    invalidExam ||
    (maximum !== 'other' && (invalidScale || invalidScore || (!!maximum && !numeric(maximum))))
  const gpaResult: Assessment =
    !score || !scale || incompatible || invalidScale || invalidScore
      ? 'unknown'
      : +score >= +minimum
        ? 'meets'
        : 'fails'
  const examResult: Assessment =
    !rule.exam || !exam || invalidExam ? 'unknown' : +exam >= +rule.exam ? 'meets' : 'fails'
  // Falling short on one route does not rule out an unreported alternative.
  const result: Assessment = invalid
    ? 'unknown'
    : !rule.exam
      ? gpaResult
      : gpaResult === 'meets' || examResult === 'meets'
        ? 'meets'
        : gpaResult === 'fails' && examResult === 'fails'
          ? 'fails'
          : 'unknown'
  return {
    result,
    gpaResult,
    examResult,
    invalid,
    incompatible,
    invalidScale,
    invalidScore,
    invalidExam,
  }
}
