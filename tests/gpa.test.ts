import assert from 'node:assert/strict'
import test from 'node:test'
import { analyzeLocal } from '../lib/analysis'
import { assessment, compare, criteriaFor } from '../lib/eligibility'
import { checkGpa, saveGpa, gpaAnswer } from '../lib/gpa'
import { withPlan } from '../lib/opportunity'

const read = (text: string, ocr = false) =>
  analyzeLocal([{ text, ocr, confidence: 98 }], new File(['test'], 'n.pdf'))
const criterion = (text: string) => criteriaFor(read(text)).find((c) => c.field === 'gpa')!
test('explicit GPA minimums preserve scale, accept boundaries and reject invalid or different units', () => {
  for (const text of [
    'Minimum GPA of 3.5/4.0.',
    'GPA must be at least 3.5 out of 4.',
    'Minimum CGPA: 3.5 on a 4-point scale.',
    'Minimum grade point average of 3.5 (on a 4.0 scale).',
  ]) {
    const c = criterion(text)
    assert.equal(c.condition, text)
    assert.equal(+c.gpa!.scale!, 4, text)
    assert.equal(compare(c, '0'), 'fails', text)
    assert.equal(compare(c, '3.4999'), 'fails')
    assert.equal(compare(c, '3.5'), 'meets')
    assert.equal(compare(c, '4'), 'meets')
    for (const value of [
      '',
      '-0.1',
      '3.5/5',
      '3.7|5',
      '|other',
      '80',
      '4.0001',
      'NaN',
      'Infinity',
      '3,7',
      '3.7e0',
      ' 3.5',
      '3.5|x',
      '3.5||90',
      '3.5|4||x',
    ]) {
      assert.equal(compare(c, value), 'unknown', value)
    }
  }
  const other = criterion('Minimum GPA: 8.25/10.')
  assert.equal(compare(other, '8.2'), 'fails')
  assert.equal(compare(other, '8.25'), 'meets')
  assert.equal(compare(other, '8.9|4'), 'unknown')
})
test('missing and malformed scales, OCR, competing scales and unsupported alternatives do not imply eligibility', () => {
  const missing = criterion('Minimum GPA of 3.5.')
  assert.equal(compare(missing, '3.6'), 'unknown')
  assert.equal(compare(missing, '3.6|4'), 'meets')
  assert.equal(compare(missing, '3.6|3'), 'unknown')
  for (const text of [
    'Minimum GPA: 3.5/0.',
    'Minimum GPA of 4.5/4.0.',
    'Minimum GPA of 3.5/4.O.',
    'Minimum GPA of 3.5/4.0/5.0.',
    'Minimum GPA of 3.5/4.0 or equivalent.',
    'Minimum GPA of 3.5/4.0 except for returning applicants.',
    'Minimum GPA of 3.5/4.0 or 125% entrance exam score.',
    'Minimum GPA of 3.5/4.0.\nMinimum GPA of 3.5/5.0.',
  ]) {
    const rules = criteriaFor(read(text))
    assert(rules.length, text)
    for (const c of rules) assert.equal(compare(c, '3.6|4'), 'unknown', text)
  }
  const ocr = criteriaFor(read('Minimum GPA of 3.5/4.0.', true))[0]
  assert.equal(compare(ocr, '3.7'), 'unknown')
})
test('a named exam alternative stays independent of GPA and counts only once', () => {
  const notice = read('Minimum GPA of 3.5/4.0 or equivalent 88% national exam score.')
  const [c] = criteriaFor(notice)
  assert.equal(c.gpa?.exam, '88')
  assert.equal(compare(c, '3.5'), 'meets')
  assert.equal(compare(c, '3.4'), 'unknown')
  assert.equal(checkGpa(c.gpa!, '3.5', '3.4').gpaResult, 'fails')
  assert.equal(compare(c, '3.4||87.99'), 'fails')
  assert.equal(compare(c, '3.49||88'), 'meets')
  assert.equal(compare(c, '||91'), 'meets')
  assert.equal(compare(c, '||85'), 'unknown')
  assert.equal(compare(c, '|other|87'), 'unknown')
  assert.equal(compare(c, '|other|89'), 'meets')
  assert.equal(compare(c, '3.5||110'), 'unknown')
  assert.equal(compare(c, '4.1||89'), 'unknown')
  const answer = { score: '3.3', maximum: '', exam: '90' }
  const value = saveGpa(answer)
  assert.deepEqual(gpaAnswer(value), answer)
  const entered = withPlan(notice, { responses: [{ key: c.key, value }] })
  assert.deepEqual(assessment(entered), { total: 1, meets: 1, fails: 0, unknown: 0, entered: true })
  const other = criterion('Minimum CGPA: 6.8/10 or entrance exam score of at least 78%.')
  assert.equal(compare(other, '6.2||78'), 'meets')
  assert.equal(compare(other, '6.2||77'), 'fails')
})
test('conflicting non-numeric study levels still require manual review', () => {
  const levels = criteriaFor(
    read('Applicants must be undergraduate students.\nApplicants must be postgraduate students.'),
  ).filter((c) => c.field === 'level')
  assert.equal(levels.length, 2)
  assert(levels.every((c) => c.review && compare(c, 'undergraduate') === 'unknown'))
})
