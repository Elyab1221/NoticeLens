import test from 'node:test'
import assert from 'node:assert/strict'
import { analyzeLocal } from '../lib/analysis'
import {
  deadlineChoice,
  deadlinesFor,
  selectedDate,
  type DateSelection,
  type Receipt,
} from '../lib/reminders'
import { ethiopianEquivalent, readDates, validGregorianDay } from '../lib/calendar-dates'
import { timelineFor } from '../lib/timeline'

const original = 'Registration deadline: July 15, 2027 (Hamle 1, 2019 E.C.).'
function analyze(text = original) {
  return analyzeLocal([{ text, ocr: false }], new File(['test'], 'application.pdf'))
}
test('Ethiopian month names, leap days, year crossings and Amharic conversion use exact civil days', () => {
  for (const [source, expected] of [
    ['Hamle 1, 2019 E.C.', '2027-07-08'],
    ['1 ሐምሌ 2019 ዓ.ም.', '2027-07-08'],
    ['Megabit 7, 2019 E.C.', '2027-03-16'],
    ['Sene 5, 2019 E.C.', '2027-06-12'],
    ['Pagumen 6, 2019 E.C.', '2027-09-11'],
    ['Meskerem 1, 2019 E.C.', '2026-09-11'],
    ['Tahsas 25, 2019 E.C.', '2027-01-03'],
  ]) {
    assert.equal(ethiopianEquivalent(source), expected, source)
    assert.equal(readDates(expected + ' (' + source + ')')[0].status, 'paired', source)
  }
  for (const source of [
    'Pagumen 6, 2018 E.C.',
    'Megabit 0, 2019 E.C.',
    'Sene 31, 2019',
    'Hamle 1',
    '2019 E.C.',
    'Unknown 1, 2019',
  ])
    assert.equal(ethiopianEquivalent(source), undefined)
  for (const iso of [
    '2027-02-29',
    '2027-00-20',
    '2027-13-01',
    '2027-04-31',
    '27-03-01',
    '2027-01-01x',
    '',
  ])
    assert.equal(validGregorianDay(iso), false)
  assert(validGregorianDay('2028-02-29'))
})
test('confirmed, converted and custom choices stay tied to the exact quote and never validate it', () => {
  const notice = analyze()
  const fact = notice.facts.find((f) => f.kind === 'date')!
  const choice = deadlineChoice(fact, notice)!
  assert.equal(choice.iso, '2027-07-15')
  assert.equal(choice.equivalent, '2027-07-08')
  const receipts = new Map<string, Receipt>()
  const set = (source: DateSelection['source'], iso: string) => {
    const receipt = {
      id: choice.id,
      noticeId: notice.id,
      confirmed: { quote: fact.quote, source, iso },
    }
    receipts.set(choice.id, receipt)
    return receipt
  }
  assert.equal(deadlinesFor([notice], '2027-01-01', receipts).length, 0)
  for (const [source, iso] of [
    ['gregorian', '2027-07-15'],
    ['ethiopian', '2027-07-08'],
    ['custom', '2027-07-12'],
  ] as const) {
    const receipt = set(source, iso)
    assert.deepEqual(selectedDate(choice, receipt), { source, iso })
    const dates = deadlinesFor([notice], '2027-01-01', receipts)
    assert.deepEqual(
      dates.map((d) => d.iso),
      [iso],
    )
    assert.equal(dates[0].dateSource, source)
    assert.equal(dates[0].confirmedByUser, true)
    const row = timelineFor(notice, dates)[0]
    assert.equal(row.review, true)
    assert.equal(row.iso, iso)
    assert.equal(row.calendar, 'conflict')
    assert.equal(row.fact?.quote, original)
    assert.equal(fact.iso, undefined)
    assert.equal(deadlinesFor([notice], '2027-08-01', receipts).length, 0)
  }
  for (const [source, iso] of [
    ['ethiopian', '2027-07-15'],
    ['gregorian', '2027-07-08'],
    ['custom', '2027-02-29'],
  ] as const) {
    set(source, iso)
    assert.equal(deadlinesFor([notice], '2027-01-01', receipts).length, 0)
  }
  const correct = set('custom', '2027-07-30')
  assert.equal(selectedDate(choice, { ...correct, noticeId: 'another' }), undefined)
  correct.confirmed.quote += ' changed'
  assert.equal(deadlinesFor([notice], '2027-01-01', receipts).length, 0)
  receipts.clear()
  assert.equal(deadlinesFor([notice], '2027-01-01', receipts).length, 0)
})
