import assert from 'node:assert/strict'
import test from 'node:test'
import { analyzeLocal, splitSentences } from '../lib/analysis'
import { criteriaFor, compare } from '../lib/eligibility'
import { readRuns } from '../lib/layout'
import { sourcePosition } from '../lib/passage'
import { reconcileSaved } from '../lib/reconcile'
import { dateHeading } from '../lib/calendar-dates'
import { timelineFor, dateStatus, overviewDates } from '../lib/timeline'
import { deadlinesFor, localDay } from '../lib/reminders'
import { sourceStatus } from '../lib/evidence'
import { parseDraft } from '../lib/planner'
import { keyOf } from '../lib/types'

const pdfPage = (lines: string[], step = 20) => ({
  ...readRuns(
    lines.map((str, i) => ({
      str,
      transform: [11, 0, 0, 11, 54, 756 - i * step],
      height: 11,
      width: str.length * 5,
    })),
  ),
  ocr: false,
})
const pdf = (...pages: string[][]) =>
  analyzeLocal(
    pages.map((lines) => pdfPage(lines)),
    new File([], 'award.pdf'),
  )

test('join contact lines and broken domain tokens only inside the same passage', () => {
  for (const [a, b, sep] of [
    [
      'Upload to https://fund.example/apply or email',
      'info@fund.example with the subject “Grant”.',
      ' ',
    ],
    ['Please send documents to', 'hr@fund.example by noon.', ' '],
    ['Submit by email: grants@', 'east-africa.example.', ''],
    ['Email grants', '@school.example by noon.', ''],
    ['Submit via grants@apply.school.', 'org with a reference.', ''],
    ['Upload to https://admissions.school.', 'edu/apply now.', ''],
    ['Send your file to admin@east-', 'africa.example.', ''],
    ['Upload to https://east.', 'example/apply now.', ''],
    ['Submit via https://grants.example/', 'path-to/apply.', ''],
    ['Upload to https://fund.example', '/students/apply?lang=en.', ''],
    ['Apply via https://scholar-', 'ships.example/register.', ''],
  ]) {
    const n = pdf([a, b, 'Requirements:', 'Must be 16 years old.'])
    const f = n.facts.find((x) => x.kind === 'instruction')!
    assert.equal(f?.quote, a + sep + b, a)
    assert.equal(n.pages[0].rawText?.split('\n')[1], b)
    assert.equal(sourcePosition(f, n.pages)?.lines?.length, 2)
  }
  for (const lines of [
    ['Apply via https://school.example.', 'Students must register.'],
    ['Submit a form by email.', 'info@school.example'],
    ['Upload to https://fund.example/apply', 'Contact the coordinator.'],
  ])
    assert.equal(pdfPage(lines).text, lines.join('\n'))
  const separated = analyzeLocal(
    [pdfPage(['Upload by email', 'new@school.example'], 38)],
    new File([], 'award.pdf'),
  )
  assert.equal(separated.facts.find((f) => f.kind === 'instruction')?.quote, 'Upload by email')
  assert.equal(
    reconcileSaved(separated).facts.find((f) => f.kind === 'instruction')?.quote,
    'Upload by email',
  )
  assert.match(pdfPage(['Contact us by email', 'new@school.example'], 38).text, /\n/)
  const long = pdf([
    'Upload to https://admissions.',
    'school.org/',
    'applications/',
    'form?year=2027',
    'Submit by email: offers@',
    'campus.school.',
    'org with your ID.',
  ])
  assert.equal(
    long.pages[0].text,
    'Upload to https://admissions.school.org/applications/form?year=2027\nSubmit by email: offers@campus.school.org with your ID.',
  )
  assert.equal(splitSentences('Upload by email\n\nhello@example.org', true).length, 2)
})

const packet = [
  'Required Application Packet:',
  '1. School transcript.',
  '2. ID card.',
  '3.',
  'One 600-word essay describing a local community',
  'problem you want to solve.',
  '4. Proof of income (optional).',
]
const reside = 'Must reside in Ethiopia, Kenya, or Rwanda at the time of application.'
const gpa = 'Minimum GPA of 3.5/4.0 or equivalent 88% national exam score.'
const intro = 'This fellowship funds tuition and mentoring for secondary graduates.'
test('structural headings supply context, complete numbered packet and source-backed eligibility', () => {
  const n = pdf(
    [
      'Student Fellowship',
      'Sponsor: School',
      '1. Program Summary:',
      intro,
      '2. Key Timeline (Check Carefully):',
    ],
    [
      'Page 2: Eligibility & Academic Requirements',
      'Applicants must satisfy ALL of the following criteria:',
      '- ' + reside,
      '- ' + gpa,
      '- Rural students are encouraged.',
      ...packet,
      'Page 2 of 3',
    ],
    [
      'Page 3: Final Deadline, Submission & Disclaimers',
      'How to Submit:',
      'Apply by 12 June 2028.',
      '3.5 points.',
      '3. Orientation at school.',
    ],
  )
  assert(
    !n.facts.some((f) =>
      /^(Page |Applicants must satisfy|How to Submit)|^(?:1|2)\. (?:Program Summary|Key Timeline)/.test(
        f.quote,
      ),
    ),
  )
  assert.equal(n.facts.find((f) => f.kind === 'purpose')?.quote, intro)
  const docs = n.facts.filter((f) => f.kind === 'document')
  assert.deepEqual(
    docs.map((f) => f.quote),
    [packet[1], packet[2], '3. ' + packet[4] + ' ' + packet[5], packet[6]],
  )
  assert.equal(docs[3].optional, true)
  assert.equal(sourcePosition(docs[2], n.pages)?.lines?.length, 3)
  const criteria = criteriaFor(n)
  assert.equal(criteria.length, 2)
  const home = criteria.find((c) => c.condition.includes(reside))!
  assert.equal(compare(home, 'yes'), 'meets')
  assert.equal(compare(home, 'no'), 'fails')
  const marks = criteria.find((c) => c.field === 'gpa')!
  assert(marks.condition.includes(gpa))
  assert.equal(compare(marks, '4.0'), 'meets')
  assert.equal(compare(marks, '3.4'), 'unknown')
  assert.equal(compare(marks, '3.4||87'), 'fails')
  assert.equal(criteriaFor(pdf(['Must reside in Kenya or submit a waiver.']))[0].review, true)
  assert.equal(criteriaFor(pdf(['Minimum GPA of 3.5/4.0']))[0].condition, 'Minimum GPA of 3.5/4.0')
})

test('saved pages recover clipped instructions, residency and missing packet items without losing progress', () => {
  const start = 'Upload the documents or email',
    end = 'team@school.example with the correct subject.'
  const n = pdf(['Page 1: Eligibility & Academic Requirements', reside, ...packet], [start, end])
  const clipped = { kind: 'instruction' as const, page: 2, value: start, quote: start }
  const old = { kind: 'requirement' as const, page: 1, value: reside, quote: reside }
  const heading = n.pages[0].text.split('\n')[0]
  n.pages[1].text = start + '\n' + end
  const savedDocs = n.facts.filter((f) => f.kind === 'document' && !f.quote.startsWith('3.'))
  n.facts = [{ ...old, quote: heading, value: heading }, old, ...savedDocs, clipped]
  n.opportunity = {
    ...n.opportunity,
    notes: [{ id: keyOf(clipped), text: 'Check with the office' }],
  }
  n.checked = [keyOf(clipped)]
  const fixed = reconcileSaved(n)
  assert.equal(fixed.pages[1].text, start + '\n' + end)
  assert(!fixed.facts.some((f) => f.quote === heading))
  assert.equal(fixed.facts.filter((f) => f.quote === reside).length, 1)
  assert.equal(criteriaFor(fixed).length, 1)
  assert.deepEqual(
    fixed.facts.filter((f) => f.kind === 'document').map((f) => f.quote[0]),
    ['1', '2', '3', '4'],
  )
  const upload = fixed.facts.find((f) => f.kind === 'instruction')!
  assert.equal(upload.quote, start + ' ' + end)
  assert.deepEqual(fixed.checked, [keyOf(upload)])
  assert.deepEqual(fixed.opportunity?.notes, [{ id: keyOf(upload), text: 'Check with the office' }])
  assert.deepEqual(reconcileSaved(fixed), fixed)
})

const en = (s: string) => s
const am = (_: string, s: string) => s
test('the final submission leads Overview even when age and submission share a date', () => {
  const final = 'Final Submission Deadline: August 10, 2027 at 11:59 PM EAT.'
  const n = pdf(
    ['Published: 1 January 2027.', 'Apply by 3 March 2027.'],
    ['Applicants must be under 22 years old on August 10, 2027.'],
    [
      'Page 3: Final Deadline, Submission & Disclaimers',
      final,
      'Interview Dates: September 2, 2027 to September 5, 2027.',
    ],
  )
  assert.equal(overviewDates(n)[0].quote, final)
  assert.equal(overviewDates(n)[0].page, 3)
  assert.deepEqual(
    timelineFor(n).map((e) => e.kind),
    ['published', 'deadline', 'age', 'deadline', 'interview', 'interview'],
  )
  assert.deepEqual(
    deadlinesFor([n], '2026-12-01').map((d) => d.fact.quote),
    ['Apply by 3 March 2027.', final],
  )
})
test('nearby deadline mentions cannot turn an age, workshop or publication date into an alert', () => {
  const n = pdf([
    'Age cutoff: 15 March 2027.',
    'Workshop will start no later than 12 March 2027.',
    '14 March 2027 – Deadline information session.',
    'Page 4 | Application Deadlines & Key Dates',
    'Applicants must be 16 as of 16 March 2027 before the submission deadline.',
    'The deadline will be announced on 17 March 2027.',
    'Deadline information session: March 18, 2027.',
    'Deadline reminder published on 19 March 2027.',
    'Orientation on 20 March 2027 before the deadline.',
    'Deadline:',
    '21 March 2027.',
    '22 March 2027 is the application deadline.',
  ])
  assert.deepEqual(
    deadlinesFor([n], '2027-01-01').map((d) => d.iso),
    ['2027-03-21', '2027-03-22'],
  )
  assert.deepEqual(
    timelineFor(n)
      .filter((e) => e.kind === 'deadline')
      .map((e) => e.iso),
    ['2027-03-21', '2027-03-22'],
  )
})
test('an earlier OCR date stays unverified across the local day boundary', () => {
  const text = 'Workshop Date: November 15, 2026.'
  const today = localDay(new Date(2026, 10, 16, 0, 1))
  assert.equal(today, '2026-11-16')
  for (const ocr of [true, false]) {
    const n = analyzeLocal([{ text, ocr, confidence: 86 }])
    const e = timelineFor(n)[0]
    assert.equal(dateStatus(e, today, en), ocr ? 'Past · Check source' : 'Past')
    assert.equal(dateStatus(e, '2026-11-15', en), ocr ? 'Check source' : 'Today')
    assert.equal(e.review, ocr)
    if (ocr) assert.match(sourceStatus(e.fact!, n, en), /OCR · check original/)
  }
})
test('date headings localize the day, never a source, unresolved pair or ambiguous value', () => {
  assert.equal(dateHeading('15 March 2027', am), '15 ማርች 2027 እ.ኤ.አ.')
  assert.equal(dateHeading('15 March 2027', en), '15 March 2027')
  assert.equal(dateHeading('2027-03-15 · 14:30', am), '15 ማርች 2027 እ.ኤ.አ. · 14:30')
  assert.equal(
    dateHeading('15 March 2027 (Megabit 6, 2019 E.C.)', am),
    '15 ማርች 2027 እ.ኤ.አ. (Megabit 6, 2019 E.C.)',
  )
  for (const date of ['15 March 2027 (Megabit 7, 2019 E.C.)', '04/05/2027', 'Tahsas 25, 2019 E.C.'])
    assert.equal(dateHeading(date, am), date)
})

test('Planner keeps the original bilingual title and associates only the explicit date with the clock', () => {
  const draft = parseDraft(
    '🚨 URGENT! የ2027 የትምህርት ዕድል - Register before Friday or Feb 14, 2027 at 2:30 PM! Bring ID & transcript.',
    new Date(2027, 1, 8),
  )
  assert.equal(draft.title, '🚨 URGENT! የ2027 የትምህርት ዕድል - Register')
  assert.equal(draft.date, '')
  assert.equal(draft.time, '')
  assert.equal(draft.dateSource, 'Friday · Feb 14, 2027 at 2:30 PM')
  assert.deepEqual(draft.options, [
    { label: 'Friday', date: '2027-02-12', time: '' },
    { label: 'Feb 14, 2027 at 2:30 PM', date: '2027-02-14', time: '14:30' },
  ])
})

test('Planner distinguishes multiple clocks, Amharic weekdays, ordinals, ranges and a single dated weekday', () => {
  const now = new Date(2027, 1, 8)
  for (const [source, title, times] of [
    ['ስብሰባ ፲፪ አርብ ወይም 2027-02-14 በ 14:30', 'ስብሰባ ፲፪', ['', '14:30']],
    [
      'ምዝገባ on Monday at 09:00 or Friday at 4 PM for Grade 11',
      'ምዝገባ for Grade 11',
      ['09:00', '16:00'],
    ],
    ['ቃለ መጠይቅ 12 February 2027 at 10 am or ማክሰኞ', 'ቃለ መጠይቅ', ['10:00', '']],
    ['Project 42 tomorrow or 14th February 2027 at 09:10', 'Project 42', ['', '09:10']],
  ] as const) {
    const draft = parseDraft(source, now)
    assert.equal(draft.date, '', source)
    assert.equal(draft.time, '', source)
    assert.equal(draft.title, title, source)
    assert.deepEqual(
      draft.options?.map((x) => x.time),
      times,
      source,
    )
  }
  assert.equal(parseDraft('Study Friday, February 12, 2027 at 4 pm', now).date, '2027-02-12')
  assert.equal(parseDraft('Study Friday, February 14, 2027 at 4 pm', now).date, '')
  assert.equal(parseDraft('በየሰኞ የጥናት ጊዜ', now).repeat, 'weekly')
  assert.equal(parseDraft('Study Friday at 4 pm', now).time, '16:00')
  assert.equal(parseDraft('ሰኞ ጥናት', now).date, '2027-02-08')
  assert.equal(parseDraft('ነገር ግን', now).date, '')
})
