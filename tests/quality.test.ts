import test from 'node:test'
import assert from 'node:assert/strict'
import { analyzeLocal } from '../lib/analysis'
import { alarmPlan } from '../lib/background-reminders'
import { localDraft, validateTranslation } from '../lib/bilingual'
import { orderedDateFacts, readDates, reconcileDates, validatedDate } from '../lib/calendar-dates'
import { readableBytes } from '../lib/database'
import { compare, criteriaFor } from '../lib/eligibility'
import { evidenceFor, support, uniquePassages } from '../lib/evidence'
import { reconcileSaved } from '../lib/reconcile'
import { sourcePosition } from '../lib/passage'
import { readRuns } from '../lib/layout'
import { restoreNotice, storeOriginal, type StoredNotice } from '../lib/local-file'
import { applicationDates } from '../lib/opportunity'
import { parseDraft } from '../lib/planner'
import { reminderCalendar } from '../lib/reminder-calendar'
import { deadlineChoice, deadlinesFor, defaultReminders, ruleId, schedule } from '../lib/reminders'
import { timelineFor } from '../lib/timeline'

const run = (str: string, x: number, y: number, width = str.length * 5) => ({
  str,
  transform: [10, 0, 0, 10, x, y],
  height: 10,
  width,
})
const doc = (text: string) => analyzeLocal([{ text, ocr: false }], new File([], 'notice.pdf'))
const requirement = 'Minimum cumulative average of 85% in Mathematics, Physics, and Chemistry'
const offer =
  'We offer a scholarship of 5,000 ETB to outstanding Grade 11 and Grade 12 students across Ethiopia.'
const pair = 'March 15, 2027 (Megabit 6, 2019 E.C.)'
test('positioned PDF lines preserve columns, lists and paragraph boundaries', () => {
  const page = readRuns([
    run('Documents', 295, 700),
    run('We offer a scholarship', 36, 700),
    run('of 5,000 ETB to outstanding Grade 11 and', 36, 682),
    run('1. Attach a recom-', 295, 680),
    run('Grade 12 students across Ethiopia.', 36, 666),
    run('mendation letter.', 311, 665),
    run('1. Minimum cumulative average of', 36, 640),
    run('2. Submit ID.', 295, 645),
    run('85% in Mathematics, Physics, and', 52, 623),
    run('Chemistry', 52, 607),
    run('2. Students must be citizens.', 36, 588),
    run('3. Bring your school ID.', 36, 574),
  ])
  assert.ok(page.text.includes(offer))
  assert.ok(
    page.text.includes(
      '1. ' + requirement + '\n2. Students must be citizens.\n3. Bring your school ID.',
    ),
  )
  assert.match(page.text, /Documents\n1\. Attach a recommendation letter\.\n2\. Submit ID\./)
  const n = doc(page.text)
  assert.equal(criteriaFor(n).filter((c) => c.condition.includes('85%')).length, 1)
  assert.equal(criteriaFor(n).filter((c) => c.fact.quote === offer).length, 1)
  assert.equal(criteriaFor(n).filter((c) => c.condition === 'Grade 12 students').length, 0)
})
test('preserve adjacent runs and punctuation, discard overprints, keep complete paragraphs separate', () => {
  const p = readRuns([
    run('Applicants', 45, 710, 50),
    run('Applicants', 45, 710, 50),
    run(' must have', 96, 710),
    run(' 85', 145, 710, 16),
    run('%', 161, 710),
    run('in three subjects.', 45, 694),
    run('unrelated text.', 45, 650),
  ])
  assert.equal(p.text, 'Applicants must have 85% in three subjects.\nunrelated text.')
})
test('isolated currency, orphan list markers and dangling thresholds warn users', () => {
  for (const text of [
    'of 5,000 ETB for students.',
    '5,000 ETB',
    'Minimum cumulative average of',
    '•',
    'Grade 12 students must have at least',
  ]) {
    assert.ok(doc('Scholarship notice\n' + text).warnings?.includes('layout'), text)
  }
})
test('cross-category and reprinted evidence stays unique without collapsing distinct conditions', () => {
  const rule = 'Applicants must be Ethiopian citizens.'
  const n = doc(
    [rule, rule, 'Applicants must be Kenyan citizens.', 'Apply online by ' + pair + '.'].join('\n'),
  )
  assert.equal(n.facts.filter((f) => f.quote === rule).length, 1)
  assert.equal(criteriaFor(n).length, 2)
  assert.equal(
    new Set(n.facts.filter((f) => f.quote.includes('Apply')).map((f) => support(f, n))).size,
    1,
  )
  assert.ok(n.warnings?.includes('layout'))
})
test('paired dates reach the planner, evidence and tracker as a single event', () => {
  const n = doc(
    'Interview April 10, 2027.\nDeadline: ' + pair + '.\nInterview date to be confirmed.',
  )
  assert.deepEqual(
    timelineFor(n).map((e) => e.iso),
    ['2027-03-15', '2027-04-10', undefined],
  )
  assert.deepEqual(
    applicationDates(n).map((f) => f.iso),
    ['2027-03-15'],
  )
  assert.deepEqual(
    deadlinesFor([n], '2027-01-01').map((f) => f.iso),
    ['2027-03-15'],
  )
  assert.ok(n.facts.find((f) => f.kind === 'date' && f.iso === '2027-03-15')?.quote.includes(pair))
  const draft = parseDraft('Ethiopian Stem Scholarship 2027. Deadline: ' + pair + '...')
  assert.equal(draft.title, 'Ethiopian Stem Scholarship 2027')
  assert.equal(draft.date, '2027-03-15')
})
test('date formats are unambiguous and dual dates agree across the short month and new year', () => {
  for (const [raw, iso] of [
    ['15/03/2027', '2027-03-15'],
    ['15 March 2027', '2027-03-15'],
    ['2027-03-15', '2027-03-15'],
    ['March 15, 2027', '2027-03-15'],
    ['15 March 2027 (6 Megabit 2019 E.C.)', '2027-03-15'],
    ['April 10, 2027 (ሚያዝያ 2 ቀን 2019 ዓ.ም.)', '2027-04-10'],
    ['11 September 2027 (Pagumen 6, 2019 E.C.)', '2027-09-11'],
    ['Meskerem 1, 2020 E.C. (2027-09-12)', '2027-09-12'],
  ]) {
    const date = readDates(raw)
    assert.equal(date.length, 1, raw)
    assert.equal(validatedDate(date[0]), iso, raw)
    assert.equal(date[0].original, raw)
    assert.equal(parseDraft('Booking. Deadline: ' + raw).date, iso)
  }
})
test('conflicting, incomplete, ambiguous and multiple dates are not silent choices', () => {
  for (const [text, status] of [
    ['15/03/2027 (Megabit 7, 2019 E.C.)', 'conflict'],
    ['15 March 2027 (2019 E.C.)', 'ambiguous'],
    ['Megabit 6, 2019 E.C.', 'ethiopian'],
    ['2019 E.C.', 'ethiopian'],
    ['ነሐሴ 5 ቀን 2018 ዓ.ም', 'ethiopian'],
    ['03/04/2027', 'ambiguous'],
    ['February 29, 2027', 'ambiguous'],
    ['15 March 2027 and 10 April 2027', 'multiple'],
    ['15 March 2027 to 10 April 2027', 'range'],
    ['March 2–15, 2027', 'range'],
    ['4–15 March 2027', 'range'],
    ['Tentative 15 March 2027', 'tentative'],
  ]) {
    assert.equal(readDates(text)[0]?.status, status, text)
    assert.equal(parseDraft('Rent. Deadline: ' + text).date, '', text)
    assert.equal(deadlinesFor([doc('Deadline: ' + text)], '2026-01-01').length, 0, text)
  }
})
test('percentages use the quoted subject set, not a GPA scale', () => {
  const [c] = criteriaFor(doc(requirement))
  assert.equal(c.condition, requirement)
  assert.equal(compare(c, '84.5'), 'fails')
  assert.equal(compare(c, '85'), 'meets')
  assert.equal(compare(c, '104'), 'unknown')
  assert.equal(compare(c, ''), 'unknown')
})
test('legacy matches preserve quotes and page navigation while deduplicating evidence', () => {
  const n = doc('Apply online by ' + pair + '.')
  const legacy = {
    ...n,
    facts: n.facts.map((f) =>
      f.kind === 'date' ? { ...f, uncertain: true, iso: undefined, value: 'March 15, 2027' } : f,
    ),
  }
  const restored = reconcileDates(legacy)
  assert.equal(deadlinesFor([restored], '2027-01-01').length, 1)
  const facts = uniquePassages(restored.facts, restored)
  assert.equal(facts.length, 1)
  assert.equal(facts[0].quote, n.pages[0].text)
  assert.equal(support(facts[0], restored), 'direct')
  assert.equal(uniquePassages([{ ...facts[0], page: 2 }, ...facts], restored).length, 2)
})
test('deadline overrides apply once across foreground, background and private calendar exports', () => {
  const n = doc('Learning grant\nDeadline: ' + pair + '.\nApply by 15 March 2027.')
  const rule = { days: [7, 1], time: '12:15', enabled: true }
  const id = ruleId(n.id + '/2027-03-15')
  const rules = new Map([[id, { id, noticeId: n.id, rule }]])
  const get = () => deadlinesFor([n, n], '2027-03-01', rules)
  const now = new Date(2027, 2, 1, 8).getTime()
  const prefs = defaultReminders
  const due = new Date(2027, 2, 8, 12, 15)
  assert.equal(get().length, 1)
  assert.equal(schedule(get(), prefs, now).next[0].at, due.getTime())
  assert.equal(alarmPlan(get(), prefs, now).length, 2)
  assert.equal(alarmPlan(get(), prefs, now)[0].at, due.getTime())
  const calendar = (titles = false) =>
    reminderCalendar(
      [...get(), ...get()],
      prefs,
      now,
      'https://example.org',
      (e) => e,
      titles,
    ).replaceAll('\r\n ', '')
  assert.equal(calendar().match(/BEGIN:VEVENT/g)?.length, 1)
  assert.equal(calendar().match(/BEGIN:VALARM/g)?.length, 2)
  assert.ok(!calendar().includes('Learning grant'))
  assert.ok(calendar(true).includes('Learning grant'))
  rule.enabled = false
  assert.equal(schedule(get(), prefs, now).next.length, 0)
  assert.equal(alarmPlan(get(), prefs, now).length, 0)
  assert.doesNotMatch(calendar(), /BEGIN:VALARM/)
  rules.clear()
  assert.equal(alarmPlan(get(), prefs, now).length, 3)
  assert.equal(alarmPlan(get(), { ...prefs, enabled: false }, now).length, 0)
})

test('do not split a paired date at an era, abbreviated month or wrapped parenthesis', () => {
  for (const label of [
    'Megabit 6, 2019 E.C. (15 March 2027)',
    '15 March 2027 G.C. (Megabit 6, 2019 E.C.)',
    'Mar. 15, 2027\n(Megabit 6, 2019 E.C.)',
    '15 March 2027 (መጋቢት 6፣ 2019 ዓ.ም.)',
  ]) {
    const n = doc('Deadline: ' + label + '. Apply online.')
    const d = n.facts.filter((f) => f.kind === 'date')
    assert.equal(d.length, 1, label)
    assert.equal(d[0].iso, '2027-03-15', label)
    assert.equal(d[0].value, label.replace('\n', ' '), label)
    assert.equal(deadlinesFor([n], '2026-01-01').length, 1, label)
    assert.equal(n.facts.find((f) => f.kind === 'instruction')?.quote, 'Apply online.')
  }
  const line = 'Deadline: ' + pair + '.'
  const am = localDraft(line)
  assert.ok(am.includes(pair))
  assert.ok(validateTranslation(line, am))
})
test('do not schedule tentative, negated or conflicting deadlines even in dual-calendar form', () => {
  for (const text of [
    'The deadline might be ' + pair,
    'Deadline may be ' + pair,
    'Do not apply by ' + pair,
    'Deadline: 15 March 2027\n(Megabit 7, 2019 E.C.)',
    'Deadline: 15 March 2027 G.C. (Megabit 7, 2019 E.C.)',
    'Deadline: 15 March 2027 (መጋቢት 7፣ 2019 ዓ.ም.)',
  ]) {
    assert.equal(parseDraft(text).date, '', text)
    assert.equal(deadlinesFor([doc(text)], '2026-01-01').length, 0, text)
    assert.equal(applicationDates(doc(text)).length, 0, text)
  }
  const n = doc('Apply online before 03/04/2027.')
  assert.deepEqual([...new Set(n.facts.map((f) => support(f, n)))], ['unclear'])
})
test('compressed ranges have no misleading title remnants or implied deadline', () => {
  for (const range of ['March 2–15, 2027', '4–15 March 2027', 'March 2 through March 15, 2027']) {
    const d = parseDraft('Booking. Deadline: ' + range)
    assert.equal(d.title, 'Booking')
    assert.equal(d.date, '')
    assert.equal(d.dateSource, range)
    assert.equal(readDates(d.dateSource)[0].status, 'range')
  }
})
test('pasted wraps retain source, percentage and bullet boundaries', () => {
  const text =
    'Grade 12 scholarship announcement\nWe offer a scholarship\nof 5,000 ETB to outstanding Grade 11 and\nGrade 12 students across Ethiopia.\n• Minimum cumulative average of\n85% in Mathematics, Physics, and\nChemistry\n• Applicants must be Ethiopian citizens.\n\nSubmit an ID.'
  const n = analyzeLocal([{ text, ocr: false }])
  assert.equal(n.pages[0].text, text)
  for (const line of [
    offer,
    '• ' + requirement,
    '• Applicants must be Ethiopian citizens.',
    'Submit an ID.',
  ]) {
    const f = n.facts.find((f) => f.quote === line)
    assert.ok(f, line)
    assert.equal(support(f, n), 'direct')
  }
})
test('device storage units follow the UI language and retain fractional sizes', () => {
  for (const [value, en, am] of [
    [0, '0 B', '0 ባይት'],
    [1024, '1 KB', '1 ኪሎባይት'],
    [1536, '1.5 KB', '1.5 ኪሎባይት'],
    [1048576, '1.0 MB', '1.0 ሜጋባይት'],
    [1024 ** 3, '1.0 GB', '1.0 ጊጋባይት'],
    [1.5 * 1024 ** 3, '1.5 GB', '1.5 ጊጋባይት'],
  ] as const) {
    assert.equal(readableBytes(value), en)
    assert.equal(
      readableBytes(value, (_, a) => a),
      am,
    )
  }
})

test('low OCR and missing source passages cannot become tracked dates from a saved ISO', () => {
  const n = doc('Apply online by ' + pair + '.')
  for (const page of [
    { ...n.pages[0], ocr: true, confidence: 46 },
    { text: 'Unrelated page', ocr: false },
  ]) {
    const changed = { ...n, pages: [page] }
    assert.equal(deadlinesFor([changed], '2027-01-01').length, 0)
    assert.equal(applicationDates(changed).length, 0)
  }
  const preserved = { ...n, facts: n.facts.map((f) => ({ ...f, uncertain: true })) }
  assert.equal(deadlinesFor([preserved], '2027-01-01').length, 1)
})
test('an explicit cutoff time is not a second date in a range', () => {
  for (const suffix of [' — 17:30', ' - 5 pm']) {
    const text = 'Deadline: March 15, 2027' + suffix
    assert.equal(parseDraft(text).date, '2027-03-15')
    assert.equal(deadlinesFor([doc(text)], '2027-01-01').length, 1)
  }
})

test('repeated wide leading joins one column without joining unrelated paragraphs, bullets or list numbers', () => {
  const page = readRuns([
    run('Scholarship notice', 50, 710),
    run('Recipients get a monthly award', 50, 688),
    run('of 4', 50, 666, 18),
    run(',', 69, 666, 2),
    run('250 ETB for books.', 72, 666),
    run('For a different programme.', 50, 625),
    run('Eligibility criteria:', 50, 595),
    run('1.', 50, 575, 8),
    run('Minimum cumulative average of 92', 64, 575, 148),
    run('%', 214, 575, 8),
    run('in Biology, Physics, and Mathematics.', 64, 558),
    run('2.', 50, 538, 8),
    run('400 hours of volunteer service.', 64, 538),
    run('Required documents:', 50, 502),
    run('1. One transcript.', 50, 482),
  ])
  assert.match(page.text, /award of 4,250 ETB for books\.\nFor a different programme/)
  assert.match(page.rawText!, /award\nof 4,250/)
  assert.match(page.text, /92% in Biology, Physics, and Mathematics\.\n2\. 400 hours/)
  const n = analyzeLocal([{ ...page, ocr: false }], new File([], 'notice.pdf'))
  assert.deepEqual(
    criteriaFor(n).map((c) => c.field),
    ['percent', 'statement'],
  )
  assert.ok(criteriaFor(n)[1].review)
  const f = criteriaFor(n)[0].fact
  const position = sourcePosition(f, n.pages)!
  assert.equal(position.original, f.quote)
  assert.deepEqual(
    position.lines?.map(([, x, y]) => [x, y]),
    [
      [50, 575],
      [64, 558],
    ],
  )
})
test('one source instruction does not invent an unknown date or lose actual uncertainty', () => {
  const email = 'Email or submit all files to awards@example.org before the application deadline.'
  const n = doc(email + '\nInterview date to be announced.')
  assert.deepEqual(
    n.facts.filter((f) => f.quote === email).map((f) => f.kind),
    ['instruction'],
  )
  assert.equal(timelineFor(n).length, 1)
  assert.equal(timelineFor(n)[0].title, 'Interview date to be announced.')
  const instruction = n.facts.find((f) => f.kind === 'instruction')!
  const conflicting = { ...instruction, kind: 'unclear' as const, uncertain: true }
  for (const entries of [
    [instruction, conflicting],
    [conflicting, instruction],
  ]) {
    const records = evidenceFor(entries, n)
    assert.equal(records.length, 1)
    assert.equal(records[0].classification, 'direct')
    assert.equal(records[0].source?.original, email)
    assert.equal(records[0].findings.length, 2)
  }
})
test('saved analyses recover source conditions, keep independent criteria and preserve exact highlights', () => {
  const one = 'Applicants must be Ethiopian citizens.'
  const two = 'Parents must be Ethiopian citizens.'
  const text = [
    'Overview:',
    offer.replace(' of 5', '\nof 5'),
    'Eligibility Criteria:',
    '- ' + one,
    '- ' + two,
    '- ' + requirement + ' .',
  ].join('\r\n')
  const n = doc(text)
  const rule = n.facts.find((f) => f.quote.includes(one))!
  const fragment = offer.slice(offer.indexOf('of 5'))
  const older = {
    ...n,
    facts: [
      rule,
      { ...rule, kind: 'requirement' as const, quote: one, value: one },
      { ...rule, quote: fragment, value: fragment },
    ],
  }
  const restored = reconcileSaved(older)
  assert.equal(older.facts.length, 3)
  assert.equal(restored.pages[0].text, text)
  assert.equal(reconcileSaved(restored), restored)
  const passages = evidenceFor(restored.facts, restored)
  assert.equal(passages.filter((p) => p.fact.quote.includes('citizens')).length, 2)
  assert.equal(passages.filter((p) => p.fact.quote.includes('5,000')).length, 1)
  const stipend = passages.find((p) => p.fact.quote.includes('5,000'))!
  assert.equal(stipend.fact.quote, offer)
  assert.ok(stipend.source?.original.includes('\nof 5,000'))
  assert.equal(stipend.source?.start, text.indexOf('We offer'))
  assert.ok(criteriaFor(restored).some((c) => c.expected === '85'))
})

test('unclassified lines under eligibility are disclosed for manual review', () => {
  const n = doc(
    'Eligibility requirements:\nDemonstrated community service\nRequired documents:\nA transcript.',
  )
  assert.ok(n.warnings?.includes('eligibility-review'))
  assert.equal(criteriaFor(n).length, 0)
  assert.ok(n.facts.some((f) => f.kind === 'document'))
})

test('Planner stores the complete expression before cleaning leading, trailing and inline titles', () => {
  const title = 'Ethiopian Stem Scholarship 2027'
  const greg = 'March 15, 2027'
  const eth = 'Megabit 6, 2019 E.C.'
  for (const source of [
    title + '. Deadline: ' + pair + '...',
    'Deadline: ' + pair + ' for ' + title,
    title + ' (Deadline: ' + pair + ')',
    title + ' • Deadline: ' + pair + ' • Apply online.',
    pair + ' — ' + title,
    'Deadline: ' + pair + '\n' + title,
  ]) {
    const draft = parseDraft(source)
    assert.equal(draft.title, title, source)
    assert.equal(draft.date, '2027-03-15', source)
    assert.equal(draft.dateSource, pair, source)
  }
  for (const [raw, date] of [
    [greg, '2027-03-15'],
    [eth, ''],
    [eth + ' (' + greg + ')', '2027-03-15'],
    [pair.replace('6,', '7,'), ''],
    ['February 30, 2027 (' + eth + ')', ''],
    ['03/04/2027', ''],
  ]) {
    const draft = parseDraft(title + ' — Deadline: ' + raw)
    assert.equal(draft.title, title)
    assert.equal(draft.date, date)
    assert.equal(draft.dateSource, raw)
  }
  const multi = parseDraft(title + '. Deadline: ' + greg + '. Deadline: April 10, 2027.')
  assert.equal(multi.date, '')
  assert.equal(multi.title, title)
  assert.equal(multi.dateSource, greg + ' · April 10, 2027')
})

test('verified deadlines stay chronological despite unclear evidence labels and duplicate sources', () => {
  const n = doc(
    'Application deadline: April 10, 2027.\nDeadline: ' +
      pair +
      '.\nApply by March 15, 2027.\nInterview date to be confirmed.',
  )
  for (const f of n.facts) if (f.kind === 'date' && f.iso === '2027-03-15') f.uncertain = true
  const rows = orderedDateFacts(n.facts)
  assert.equal(rows[0].iso, '2027-03-15')
  assert.ok(rows[0].uncertain)
  assert.equal(rows.at(-1)?.iso, '2027-04-10')
  const events = timelineFor(n)
  assert.equal(events[0].iso, '2027-03-15')
  assert.equal(events.at(-1)?.iso, undefined)
  const dates = deadlinesFor([n, n], '2027-03-01')
  assert.deepEqual(
    dates.map((d) => d.iso),
    ['2027-03-15', '2027-04-10'],
  )
  assert.equal(dates[0].fact.value, pair)
  const file = reminderCalendar(
    [...dates.reverse(), ...dates],
    defaultReminders,
    new Date(2027, 2, 1).getTime(),
    'https://example.org',
    (s) => s,
  ).replaceAll('\r\n ', '')
  assert.equal(file.match(/BEGIN:VEVENT/g)?.length, 2)
  assert.ok(file.indexOf('DATE:20270315') < file.indexOf('DATE:20270410'))
  assert.ok(file.includes('Megabit 6\\, 2019 E.C.'))
})

test('calendar conflict confirmation applies only to the exact source and Gregorian candidate', () => {
  const conflict = pair.replace('6,', '7,')
  const n = doc('Application deadline: ' + conflict + '.')
  const f = n.facts.find((f) => f.kind === 'date')!
  const c = deadlineChoice(f, n)
  assert.ok(c)
  assert.equal(c.iso, '2027-03-15')
  const receipt = { id: c.id, noticeId: n.id, confirmed: { quote: f.quote, iso: c.iso } }
  const choices = new Map([[c.id, receipt]])
  assert.equal(deadlinesFor([n], '2027-01-01').length, 0)
  assert.equal(deadlinesFor([n], '2027-01-01', choices)[0]?.confirmedByUser, true)
  assert.equal(f.iso, undefined)
  receipt.confirmed.iso = '2027-03-16'
  assert.equal(deadlinesFor([n], '2027-01-01', choices).length, 0)
  receipt.confirmed = { quote: f.quote + ' changed', iso: c.iso }
  assert.equal(deadlinesFor([n], '2027-01-01', choices).length, 0)
  for (const text of [
    'Tentative deadline: ' + conflict,
    'Deadline: ' + conflict + ' or April 10, 2027.',
    'No deadline: ' + conflict,
    'Deadline: ' + conflict + ' postponed.',
  ]) {
    const disputed = doc(text)
    assert.equal(
      disputed.facts.some((f) => deadlineChoice(f, disputed)),
      false,
      text,
    )
  }
})

test('a rejected File can round-trip as bytes without hiding quota or revision failures', async () => {
  const original = new File([new Uint8Array([0, 2, 255, 1, 42])], 'ማስታወቂያ.pdf', {
    type: 'application/pdf',
    lastModified: 1285,
  })
  const n = doc('Deadline: March 15, 2027.')
  let attempts = 0
  await storeOriginal(original, async (row) => {
    assert.equal(row, original)
    attempts++
  })
  assert.equal(attempts, 1)
  for (const error of [
    new Error('stale'),
    new DOMException('No space', 'QuotaExceededError'),
    new DOMException('Database is closed', 'UnknownError'),
  ]) {
    attempts = 0
    await assert.rejects(
      storeOriginal(original, async () => {
        attempts++
        throw error
      }),
      (e) => e === error,
    )
    assert.equal(attempts, 1)
  }
  attempts = 0
  let result: StoredNotice['original']
  await storeOriginal(original, async (file) => {
    attempts++
    if (file === original)
      throw new DOMException(
        'Error preparing Blob/File data to be stored in object store',
        'UnknownError',
      )
    result = file
  })
  assert.equal(attempts, 2)
  const restored = restoreNotice({ ...n, original: result })
  assert.ok(restored.original instanceof File)
  assert.equal(restored.original.name, original.name)
  assert.equal(restored.original.type, original.type)
  assert.equal(restored.original.lastModified, original.lastModified)
  assert.deepEqual(await restored.original.arrayBuffer(), await original.arrayBuffer())
  assert.equal(JSON.stringify(restored).includes('"contents"'), false)
  await assert.rejects(
    storeOriginal(original, async () => {
      throw new Error('stale')
    }),
    /stale/,
  )
})
