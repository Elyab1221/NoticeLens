import test from 'node:test'
import assert from 'node:assert/strict'
import { analyzeLocal } from '../lib/analysis'
import { criteriaFor, compare, assessment } from '../lib/eligibility'
import {
  roadmap,
  applicationDates,
  withPlan,
  summaryCounts,
  progress,
  institutionOf,
} from '../lib/opportunity'
import { keyOf } from '../lib/types'

const read = (text: string, ocr = false) =>
  analyzeLocal([{ text, ocr, confidence: 99 }], new File(['test'], 'notice.pdf'))
const notice = read(
  [
    'Bale University',
    'Scholarship Application',
    'Applicants must be undergraduate students.',
    'Minimum GPA: 3.5.',
    'Applicants must be Ethiopian citizens.',
    'Submit your transcript by 21 June 2028.',
    'A recommendation letter is optional.',
  ].join('\n'),
)
test('comparisons use separate sourced conditions and voluntary answers', () => {
  const criteria = criteriaFor(notice)
  assert.equal(criteria.length, 3)
  const [level, gpa, citizen] = criteria
  assert.equal(compare(level, 'school'), 'fails')
  assert.equal(compare(level, 'undergraduate'), 'meets')
  assert.equal(compare(citizen, 'yes'), 'meets')
  assert.equal(compare(citizen, 'no'), 'fails')
  // With no published scale, both the score and a confirmed shared maximum are required.
  assert.equal(compare(gpa, '3.5'), 'unknown')
  assert.equal(compare(gpa, '3.49'), 'unknown')
  assert.equal(compare(gpa, '3.5|4'), 'meets')
  assert.equal(compare(gpa, '3.49|4'), 'fails')
  assert.equal(compare(gpa, ''), 'unknown')
  assert.equal(compare(gpa, 'NaN'), 'unknown')
  const scaled = criteriaFor(read('Minimum GPA: 3.5 out of 4.0.'))[0]
  assert.equal(compare(scaled, '5'), 'unknown')
  assert.equal(compare(scaled, '3.9'), 'meets')
  assert.equal(assessment(notice).unknown, 3)
  const legacy = withPlan(notice, { responses: [{ key: gpa.key, value: '3.9' }] })
  assert.equal(assessment(legacy).unknown, 3)
  const entered = withPlan(notice, { responses: [{ key: gpa.key, value: '3.9|4' }] })
  assert.equal(assessment(entered).meets, 1)
  assert.equal(assessment(entered).unknown, 2)
  assert.equal(assessment(withPlan(entered, { responses: [] })).entered, false)
  assert.equal(institutionOf(notice), 'Bale University')
})
test('missing, disputed, conditional, poor sources and unrelated GPA never imply a match', () => {
  assert.deepEqual(criteriaFor(read('Registration is open.')), [])
  for (const n of [
    read('Minimum GPA: 3.5 or equivalent.'),
    read('Minimum GPA: 3.0.\nMinimum GPA: 3.5.'),
    read('Minimum GPA: 3.5.', true),
    read('GPA is not required.'),
  ]) {
    const criteria = criteriaFor(n)
    assert.ok(criteria.length)
    for (const c of criteria) assert.equal(compare(c, '4'), 'unknown')
  }
  assert.deepEqual(criteriaFor({ ...notice, pages: [{ ocr: false, text: 'Another notice.' }] }), [])
})
test('roadmap preserves existing checks and separates personal, optional and published steps', () => {
  const step = notice.facts.find((f) => f.kind === 'document')!
  const n = withPlan(
    { ...notice, checked: [keyOf(step)] },
    {
      stage: 'preparing',
      notes: [{ id: keyOf(step), text: 'Office' }],
      personal: [{ id: 'personal-1', title: 'Call', due: '2028-06-01' }],
    },
  )
  const entries = roadmap(n)
  assert.equal(entries[0].kind, 'suggestion')
  const official = entries.find((s) => s.id === keyOf(step))!
  assert.equal(official.done, true)
  assert.equal(official.note, 'Office')
  assert.equal(official.due, '21 June 2028')
  assert.ok(entries.some((s) => s.kind === 'optional'))
  assert.ok(entries.some((s) => s.kind === 'personal' && !s.fact))
  assert.equal(progress(n).done, 1)
  assert.equal(applicationDates(n)[0].iso, '2028-06-21')
  assert.deepEqual(summaryCounts([n, withPlan(n, { stage: 'archived' })]), {
    total: 2,
    inProgress: 1,
    remaining: entries.length - 1,
  })
})

test('examples, past cohorts, event descriptions and eligibility headings are not new conditions', () => {
  for (const text of [
    'Eligibility criteria:',
    'Previous scholars had a minimum GPA of 3.6.',
    'Last year 35 Ethiopian citizens received support.',
    'Ethiopian citizens are welcome to the information session.',
    'At least 50 undergraduate students attended our event.',
    'ባለፈው ዓመት 20 የኢትዮጵያ ዜጎች ተመርቀዋል።',
  ]) {
    assert.deepEqual(criteriaFor(read(text)), [], text)
  }
  assert.equal(criteriaFor(read('All Grade 12 students must attend orientation.'))[0].review, true)
  assert.equal(
    institutionOf(read('University of Gondar\nScholars Program')),
    'University of Gondar',
  )
  assert.equal(institutionOf(read('Ministry of Education\nSchool notice')), 'Ministry of Education')
})
test('a combined criterion asks once per condition and completion does not imply current grade', () => {
  const group = criteriaFor(
    read('Applicants must be Ethiopian citizens and have a minimum GPA of 3.5.'),
  )
  assert.deepEqual(
    group.map((c) => c.field),
    ['gpa', 'statement'],
  )
  assert.deepEqual(
    group.map((c, i) => compare(c, i === 0 ? '3.5' : 'yes')),
    ['unknown', 'meets'],
  )
  assert.deepEqual(
    group.map((c, i) => compare(c, i === 0 ? '3.5|4' : 'yes')),
    ['meets', 'meets'],
  )
  const criteria = criteriaFor(
    read('Applicants must have completed Grade 12.\nApplicants must be at least 18 years old.'),
  )
  assert.deepEqual(
    criteria.map((c) => c.field),
    ['statement', 'statement'],
  )
  assert.equal(compare(criteria[0], ''), 'unknown')
  assert.equal(compare(criteria[0], 'yes'), 'meets')
  assert.equal(compare(criteria[1], 'no'), 'fails')
})
