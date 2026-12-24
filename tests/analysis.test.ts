import test from 'node:test'
import assert from 'node:assert/strict'
import { analyzeLocal, dateMatches, detect, normalizeDate } from '../lib/analysis'
import { Analysis, ground, checkTranslation, checkAnswer, Input } from '../lib/ai/schemas'
import { providerError } from '../lib/ai/provider'
import { tasksOf } from '../lib/types'
const file = new File(['test'], 'scholarship.pdf')
const quote = 'The application deadline is 15 March 2027.'
const pages = ['Scholarship notice', quote]
const fact = {
  kind: 'date',
  value: '15 March 2027',
  page: 2,
  quote,
  optional: false,
  uncertain: false,
  note: '',
}
const base = {
  title: 'Scholarship notice',
  summary: quote,
  category: 'Scholarship',
  explanation: 'Check your eligibility.',
  facts: [fact],
  missing: [],
}

test('English dates and unknown calendars', () => {
  assert.equal(normalizeDate('15 March 2027', quote), '2027-03-15')
  assert.equal(normalizeDate('December 3, 2027', ''), '2027-12-03')
  for (const date of ['2027-02-30', '15 March', '03/04/2027', '2027-13-24', '09/01/27'])
    assert.equal(normalizeDate(date, ''), undefined)
  assert.equal(normalizeDate('15 March 2027', '15 March 2027 E.C.'), undefined)
  assert.deepEqual(dateMatches('መጋቢት 15 ቀን 2019 ዓ.ም'), ['መጋቢት 15 ቀን 2019'])
  assert.equal(detect('የትምህርት ቤት ማስታወቂያ'), 'am')
})
test('source passages, optional tasks and absent deadline', () => {
  const n = analyzeLocal(
    [
      {
        text: 'School Announcement\nPlease bring a school ID. A personal statement is optional.',
        ocr: false,
      },
    ],
    file,
  )
  assert.equal(
    n.facts.some((f) => f.kind === 'date'),
    false,
  )
  assert.equal(tasksOf(n).length, 2)
  assert.equal(tasksOf(n)[1].optional, true)
  assert.ok(n.facts.every((f) => n.pages[f.page - 1].text.includes(f.quote)))
})
test('ambiguous and contradictory requirements require review', () => {
  const n = analyzeLocal(
    [
      {
        text: 'The deadline is 03/04/2027. Do not submit your transcript. The closing date is TBD.',
        ocr: false,
      },
    ],
    file,
  )
  assert.ok(n.facts.every((f) => f.uncertain))
  assert.equal(tasksOf(n).length, 0)
})
test('discard invented quote, date, page, title and values', () => {
  const result = ground(
    Analysis.parse({
      ...base,
      title: 'Made up',
      facts: [
        fact,
        { ...fact, page: 1 },
        { ...fact, value: '17 March 2027' },
        { ...fact, quote: 'Unrelated page' },
      ],
    }),
    pages,
    'en',
  )
  assert.equal(result.dropped, 3)
  assert.equal(result.title, '')
  assert.equal(result.facts[0].iso, '2027-03-15')
  assert.throws(() =>
    ground(Analysis.parse({ ...base, summary: 'You must pay 300 ETB.' }), pages, 'en'),
  )
  assert.throws(() =>
    ground(
      Analysis.parse({ ...base, summary: 'Apply at Gondar Central University.' }),
      pages,
      'en',
    ),
  )
  assert.throws(() => Analysis.parse({ text: 'bad data' }))
})
test('translation integrity and answers use original evidence', () => {
  assert.throws(() => checkTranslation(quote, 'መጋቢት 15 ቀን 2027'))
  assert.throws(() => checkTranslation('Contact Addis Ababa University', 'አዲስ አበባ ዩኒቨርሲቲ'))
  assert.equal(checkTranslation(quote, 'እስከ 15 March 2027'), 'እስከ 15 March 2027')
  assert.throws(() =>
    checkAnswer({ answer: 'There is a fee of 20.', sources: [{ quote, page: 2 }] }, pages),
  )
  assert.equal(checkAnswer({ answer: 'Unsupported', sources: [] }, pages).answer, '')
})
test('limits and provider failures', () => {
  assert.equal(
    Input.safeParse({ action: 'analyze', language: 'en', pages: Array(21).fill('x') }).success,
    false,
  )
  assert.equal(Input.safeParse({ action: 'test', pages }).success, false)
  assert.deepEqual(providerError({ status: 429 }), ['quota', 429])
  assert.deepEqual(providerError({ status: 403 }), ['credentials', 401])
  assert.deepEqual(providerError(new Error()), ['network', 503])
})
