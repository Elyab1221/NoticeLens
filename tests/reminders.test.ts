import assert from 'node:assert/strict'
import test from 'node:test'
import { analyzeLocal } from '../lib/analysis'
import {
  deadlinesFor,
  defaultReminders,
  dueLabel,
  localDay,
  reminderPreferences,
  reminderTime,
  schedule,
} from '../lib/reminders'
import { reminderCalendar } from '../lib/reminder-calendar'

const fromText = (text: string, confidence?: number) =>
  analyzeLocal(
    [{ text, ocr: confidence !== undefined, confidence }],
    new File([''], 'Private application.pdf'),
  )
const scholar = fromText(
  'Scholarship Notice\nApplications open on 1 March 2027.\nThe deadline is 15 March 2027.\nSubmit your forms by 15 March 2027.',
)
const dates = deadlinesFor([scholar], '2027-03-10')

test('only unambiguous closing dates produce deduplicated reminders, including Amharic', () => {
  assert.equal(dates.length, 1)
  assert.equal(dates[0].iso, '2027-03-15')
  const n = fromText('የምዝገባ ማስታወቂያ\nየመጨረሻ ቀን 2027-03-14 ነው።')
  assert.deepEqual(
    deadlinesFor([scholar, n], '2027-03-01').map((d) => d.iso),
    ['2027-03-14', '2027-03-15'],
  )
  assert.equal(deadlinesFor([scholar], '2027-03-16').length, 0)
  assert.equal(deadlinesFor([{ ...scholar, id: 'example' }], '2027-03-10').length, 0)
  assert.equal(deadlinesFor([fromText('Due by 15 March 2027.', 35)], '2027-03-10').length, 0)
  const skip = fromText(
    [
      'Applicants must be 18 on 12 March 2027.',
      'The original deadline was 16 March 2027.',
      'The deadline is 30 February 2027.',
      'The deadline is tentatively 17 March 2027.',
      'Applications open on 17 March 2027.',
      'Submit your application by 03/04/2027.',
      'Applications are open from 15 March 2027 until 20 March 2027.',
      'Deadline is 14 March 2027 Ethiopian calendar.',
      'የመጨረሻ ቀን ሰኔ 25 ቀን 2019 ዓ.ም ነው።',
      'The interview is on 14 March 2027.',
      'Opened by the university on 13 March 2027.',
    ].join('\n'),
  )
  assert.deepEqual(
    deadlinesFor([skip], '2027-03-01').map((d) => d.fact.quote),
    [],
  )
})

test('December abbreviations are distinct from Ethiopian calendar markers and opening dates', () => {
  const n = fromText(
    [
      'Application deadline: 25 Dec 2026',
      'Applications open by 21 Dec 2026.',
      'The registration deadline is not 20 Dec 2026.',
      'Apply by 25 Dec 2027 E.C.',
      'Submit by 25 December 2027 EC.',
    ].join('\n'),
  )
  assert.deepEqual(
    deadlinesFor([n], '2026-12-20').map((d) => d.iso),
    ['2026-12-25'],
  )
  assert.equal(
    deadlinesFor([{ ...n, pages: [{ ...n.pages[0], ocr: true, confidence: 32 }] }], '2026-12-20')
      .length,
    0,
  )
})

test('device calendar, custom time, catch-up and exact boundaries', () => {
  const local = (day: number, hour = 9, minute = 0) =>
    new Date(2027, 2, day, hour, minute).getTime()
  const check = (at: number) => schedule(dates, defaultReminders, at)
  assert.equal(localDay(new Date(2027, 2, 12, 0, 0)), '2027-03-12')
  assert.equal(reminderTime('2027-03-15', 3, '09:00'), local(12))
  assert.equal(reminderTime('2027-03-15', 1, '09:00'), local(14))
  assert.equal(check(local(12) - 1).due.length, 0)
  assert.equal(check(local(12)).due[0].offset, 3)
  assert.equal(check(local(12)).next[0].at, local(14))
  assert.deepEqual(
    check(local(14, 23)).due.map((r) => r.offset),
    [1],
  )
  assert.equal(check(local(15)).due[0].offset, 0)
  assert.equal(check(local(15)).next.length, 0)
  assert.equal(
    dueLabel('2027-03-15', '2027-03-14', (s) => s),
    'Due tomorrow',
  )
  const prefs = reminderPreferences('{"days":[5,5,-5,1.5,0,366],"time":"12:34"}')
  assert.deepEqual(prefs.days, [5, 0])
  assert.equal(schedule(dates, prefs, local(10, 12, 33)).next[0].at, local(10, 12, 34))
  assert.deepEqual(schedule(dates, { ...prefs, enabled: false }, local(15)), { due: [], next: [] })
  assert.deepEqual(
    reminderPreferences('{"days":[],"time":"25:90","browser":"true"}'),
    defaultReminders,
  )
  assert.deepEqual(reminderPreferences('broken'), defaultReminders)
})

test('calendar events are future only, device-local and private, with folded UTF-8 and stable IDs', () => {
  const now = new Date(2027, 2, 13, 12).getTime()
  const contents = reminderCalendar(
    dates,
    defaultReminders,
    now,
    'https://example.org',
    (_, am) => am,
  )
  const lines = contents.split('\r\n')
  assert.ok(lines.every((l) => Buffer.byteLength(l) <= 75))
  assert.equal(lines.filter((l) => l === 'BEGIN:VEVENT').length, 1)
  assert.equal(lines.filter((l) => l.startsWith('TRIGGER;VALUE=DATE-TIME:')).length, 2)
  assert.ok(
    !contents.includes('Scholarship') &&
      !contents.includes('Private') &&
      !contents.includes(scholar.facts[0].quote),
  )
  assert.ok(
    contents
      .replaceAll('\r\n ', '')
      .includes('https://example.org/#notice/' + scholar.id + '/dates'),
  )
  assert.ok(
    contents.includes(
      'TRIGGER;VALUE=DATE-TIME:' +
        new Date(2027, 2, 14, 9).toISOString().replace(/[-:]/g, '').replace('.000', ''),
    ),
  )
  assert.ok(contents.includes('CLASS:PRIVATE'))
  assert.equal(
    reminderCalendar([], defaultReminders, now, 'https://example.org', (en) => en),
    '',
  )
  assert.equal(
    reminderCalendar(
      dates,
      defaultReminders,
      new Date(2027, 2, 16, 0).getTime(),
      'https://example.org',
      (en) => en,
    ),
    '',
  )
})
