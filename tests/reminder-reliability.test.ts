import 'fake-indexeddb/auto'
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { analyzeLocal } from '../lib/analysis'
import { fingerprint, DuplicateNotice } from '../lib/fingerprint'
import {
  datesForNotice,
  deadlinesFor,
  defaultReminders as prefs,
  eventRule,
  schedule,
  ruleId,
  selectedDate,
  reviewChoice,
  type Receipt,
} from '../lib/reminders'
import { readClock, localTime, localDay } from '../lib/event-time'
import { taskSchedule, taskAlarms, parseDraft, type Task } from '../lib/planner'
import { alarmPlan, expired } from '../lib/background-reminders'
import { reminderCalendar, taskCalendar } from '../lib/reminder-calendar'
import {
  db,
  DuplicateTask,
  saveNotice,
  savedNotices,
  writeTask,
  manageAlert,
  markReminders,
  reminderReceipts,
  changeDeadlineAlert,
  confirmDeadline,
} from '../lib/database'
import { dateRole } from '../lib/date-role'
import { timelineFor } from '../lib/timeline'

after(() => db.close())
const document = (text: string, bytes = text, name = 'notice.pdf') =>
  analyzeLocal([{ ocr: false, text }], new File([bytes], name, { type: 'application/pdf' }))
const day = '2027-03-15',
  start = Date.UTC(2027, 2, 1)
const quote = 'Application deadline: March 15, 2027 (Megabit 6, 2019 E.C.) at 5:00 PM EAT.'
const original = document(quote)
const data = (notice = original) => datesForNotice(notice, '2027-01-01')
const calendar = (dates: ReturnType<typeof data>, show = false) =>
  reminderCalendar(dates, prefs, start, 'https://example.org', (s) => s, show).replaceAll(
    '\r\n ',
    '',
  )
test('preserve exact source text, AM/PM, explicit offsets, local day rollover and UTC instants', () => {
  for (const [text, iso] of [
    ['5:00 PM EAT', '2027-03-15T14:00:00Z'],
    ['5:00 p.m. East Africa Time', '2027-03-15T14:00:00Z'],
    ['12:00 am (UTC+05:30)', '2027-03-14T18:30:00Z'],
    ['08:45 GMT+5:45', '2027-03-15T03:00:00Z'],
    ['12 PM GMT', '2027-03-15T12:00:00Z'],
    ['noon UTC', '2027-03-15T12:00:00Z'],
    ['23:59 -0400', '2027-03-16T03:59:00Z'],
    ['01:00Z', '2027-03-15T01:00:00Z'],
  ]) {
    const observed = readClock(text, day)
    assert.ok(observed && observed !== 'review', text)
    assert.equal(observed.at, Date.parse(iso), text)
    assert.equal(observed.day, localDay(new Date(iso)))
    assert.equal(observed.time, localTime(new Date(iso)))
    const draft = parseDraft('Exam on March 15, 2027 at ' + text)
    assert.equal(draft.date, observed.day)
    assert.equal(draft.time, observed.time)
    assert(draft.dateSource?.includes(text), text)
  }
  const d = data()[0]
  assert.equal(d.fact.quote, quote)
  assert.equal(d.clock?.at, Date.UTC(2027, 2, 15, 14))
  assert.equal(eventRule(d, prefs).time, d.clock?.time)
  assert.equal(alarmPlan([d], prefs, start).at(-1)?.at, d.clock?.at)
  assert.equal(schedule([d], prefs, d.clock!.at).due[0]?.at, d.clock?.at)
  assert.match(calendar([d]), /DTSTART:20270315T140000Z/)
  d.rule = { time: '07:12', days: [1], enabled: true }
  assert.equal(eventRule(d, prefs).time, '07:12')
  assert.match(calendar([d]), /DTSTART:20270315T140000Z/)
  assert.equal(alarmPlan([d], prefs, start)[0]?.at, new Date(2027, 2, 14, 7, 12).getTime())
  const local = data(document('Deadline: March 15, 2027 at 17:15.'))[0]
  assert.equal(local.clock?.time, '17:15')
  assert.equal(local.clock?.zone, undefined)
  const noTime = data(document('Deadline: March 15, 2027.'))[0]
  assert.equal(noTime.clock, undefined)
  assert.equal(eventRule(noTime, { ...prefs, time: '11:43' }).time, '11:43')
  assert.match(calendar([noTime]), /DTSTART;VALUE=DATE:20270315/)
})
test('ambiguous clocks, untrusted passages, incomplete dates and disputed time need verification', () => {
  for (const text of [
    '2:00 PM CST',
    '17:00 IST',
    '5:15 pm London time',
    '5:00 or 7:00 pm',
    '5:00 Ethiopian local time',
    'ከሰዓት በኋላ 5:00',
    '5:00 (Ethiopian time)',
    '26:00',
    '13:99',
    '12:30 UTC+15:00',
    '5 PM to 7 PM',
  ]) {
    assert.equal(readClock(text, day), 'review', text)
    const doc = document('Deadline: March 15, 2027 at ' + text)
    assert.equal(data(doc).length, 0, text)
    const fact = doc.facts.find((f) => f.kind === 'date')!
    const choice = reviewChoice(fact, doc)
    assert(choice?.needsTime, text)
    assert(
      !selectedDate(choice, {
        id: choice.id,
        noticeId: doc.id,
        confirmed: { quote: fact.quote, iso: day },
      }),
    )
    assert.equal(parseDraft('Deadline: March 15, 2027 at ' + text).time, '', text)
  }
  const canceled = document(
    'Interview on March 14, 2027 cancelled.\nPrevious deadline: April 12, 2027.\nTentative deadline: March 21, 2027.\nExamination on 04/05/2027.\nInterview from March 25, 2027 to March 27, 2027.',
  )
  assert.deepEqual(data(canceled), [])
  const low = { ...original, pages: [{ text: quote, ocr: true, confidence: 39 }] }
  assert.deepEqual(data(low), [])
  assert(
    reviewChoice(
      low.facts.find((f) => f.kind === 'date')!,
      low,
    ),
  )
  assert.deepEqual(data({ ...original, pages: [{ text: 'unrelated', ocr: false }] }), [])
})
test('events are opt-in, same-day events have separate keys and informational dates are excluded', () => {
  const n = document(
    [
      quote,
      'Registration: March 16, 2027.',
      'Interview on March 18, 2027 at 2 pm EAT.',
      'Interview on March 18, 2027 at 4 pm EAT.',
      'Entrance exam on March 18, 2027 at 2 pm EAT.',
      'Orientation on March 20, 2027.',
      'Submit documents on March 22, 2027.',
      'Published on March 8, 2027.',
      'Applicants must be under 20 on March 10, 2027.',
    ].join('\n'),
  )
  assert.deepEqual(
    data(n).map((d) => d.role),
    ['deadline', 'registration', 'interview', 'interview', 'exam', 'orientation', 'submission'],
  )
  assert.equal(deadlinesFor([n], '2027-01-01').length, 1)
  assert.equal(new Set(data(n).map((d) => d.key)).size, 7)
  const r = new Map<string, Receipt>()
  for (const d of data(n).slice(1)) {
    assert.equal(eventRule(d, prefs).enabled, false)
    const id = ruleId(d.key)
    r.set(id, {
      id,
      noticeId: n.id,
      rule: { enabled: true, days: [0], time: '09:13', followSource: true },
    })
  }
  const scheduled = deadlinesFor([n], '2027-01-01', r)
  assert.equal(scheduled.length, 7)
  assert.equal(alarmPlan(scheduled, prefs, start).length, 9)
  assert.equal(new Set(calendar(scheduled).match(/^UID:.+$/gm)).size, 7)
  assert.equal(timelineFor(n, scheduled).find((d) => d.title.includes('Entrance'))?.kind, 'exam')
  assert.equal(dateRole('Age cutoff: March 14, 2027.', 'March 14, 2027'), 'age')
})

test('uploads use exact bytes, reject concurrent duplicates and leave earlier records and receipts intact', async () => {
  const a = document(quote, 'old-v1', 'name.pdf')
  const b = document(quote, 'old-v1', 'renamed.pdf')
  const v = document(quote, 'new-v2', 'name.pdf')
  assert.equal(await fingerprint(a.original!), await fingerprint(b.original!))
  assert.notEqual(await fingerprint(a.original!), await fingerprint(v.original!))
  const writes = await Promise.allSettled([saveNotice(a, false), saveNotice(b, false)])
  assert.equal(writes.filter((r) => r.status === 'fulfilled').length, 1)
  assert(writes.some((r) => r.status === 'rejected' && r.reason instanceof DuplicateNotice))
  await saveNotice(v, false)
  assert.equal((await savedNotices())?.length, 2)
  const old1 = document(quote, 'old-duplicates'),
    old2 = document(quote, 'old-duplicates')
  await db.notices.bulkPut([old1, old2])
  const key = old1.id + '/' + day + '/3'
  await db.reminders.put({ id: key, noticeId: old1.id, dismissed: true })
  const preserved = (await savedNotices())!.filter((n) => [old1.id, old2.id].includes(n.id))
  assert.equal(preserved.length, 2)
  assert.ok(preserved[0].fingerprint)
  assert.equal(preserved[0].fingerprint, preserved[1].fingerprint)
  const dates = deadlinesFor(preserved, '2027-01-01')
  const receipts = await reminderReceipts()
  assert.equal(alarmPlan(dates, prefs, start, receipts).length, 2)
  assert.equal(schedule(dates, prefs, Date.UTC(2027, 2, 12, 22), receipts).due.length, 0)
  assert((await db.reminders.get(key))?.dismissed)
  const separate = document(quote, 'old-v1', 'another.pdf')
  await assert.rejects(saveNotice(separate, false), DuplicateNotice)
})
test('review before opt-in, undo and removal leave other alerts on the same date intact', async () => {
  const n = document(
    'Deadline: June 22, 2032.\nOrientation on June 22, 2032 at 9:00 CST.\nInterview on June 22, 2032 at noon EAT.',
  )
  await saveNotice(n, false)
  const saved = (await savedNotices())!.find((row) => row.id === n.id)!
  const choice = reviewChoice(
    saved.facts.find((f) => f.kind === 'date' && f.quote.startsWith('Orientation'))!,
    saved,
  )!
  const selection = { source: 'gregorian' as const, iso: '2032-06-22', time: '09:45' }
  await assert.rejects(confirmDeadline(choice, { ...selection, time: undefined }))
  await confirmDeadline(choice, selection)
  const all = async () => datesForNotice(saved, '', await reminderReceipts())
  const on = async () => deadlinesFor([saved], '', await reminderReceipts())
  assert.equal((await on()).length, 1)
  for (const event of (await all()).slice(1)) {
    await changeDeadlineAlert(event, {
      enabled: true,
      days: [0],
      time: '09:45',
      followSource: true,
    })
  }
  assert.equal((await on()).length, 3)
  await confirmDeadline(choice, undefined, selection)
  const remaining = await on()
  assert.deepEqual(
    remaining.map((d) => d.role),
    ['deadline', 'interview'],
  )
  assert.equal(remaining[1].rule?.enabled, true)
  await changeDeadlineAlert(remaining[1], { enabled: false, days: [1], time: '10:00' })
  assert.equal((await on()).length, 1)
})
test('receipt changes survive reload, match background triggers, suppress stale claims and undo atomically', async () => {
  const n = document('Deadline: January 25, 2032 at 15:00.')
  await saveNotice(n, false)
  const saved = (await savedNotices())!.find((row) => row.id === n.id)!
  const current = new Date(2032, 0, 24, 16).getTime()
  const alerts = async (now: number) => {
    const receipts = await reminderReceipts()
    const dates = deadlinesFor([saved], '2032-01-18', receipts)
    return {
      ...schedule(dates, prefs, now, receipts),
      alarms: alarmPlan(dates, prefs, now, receipts),
    }
  }
  const [due] = (await alerts(current)).due
  assert.equal(due.offset, 1)
  await markReminders([due], 'sent')
  const token = await manageAlert(due, 10)
  const wake = due.at + 600000
  assert.deepEqual(await markReminders([due], 'sent'), [])
  assert.equal((await alerts(wake - 1)).due.length, 0)
  assert.equal((await alerts(wake - 1)).next[0].at, wake)
  assert.equal((await alerts(wake - 1)).alarms[0].at, wake)
  const active = (await alerts(wake)).due[0]
  assert.equal(active.receipt, due.receipt)
  const dismiss = await manageAlert(active, 'dismiss')
  assert.equal((await alerts(wake)).due.length, 0)
  await assert.rejects(manageAlert(due, 10, token))
  await manageAlert(active, 'dismiss', dismiss)
  assert.equal((await alerts(wake)).due.length, 1)
  const done = await manageAlert(active, 'done')
  assert.deepEqual(await alerts(wake), { next: [], due: [], alarms: [] })
  assert.deepEqual(await markReminders([active], 'sent'), [])
  await manageAlert(active, 'done', done)
  assert.equal((await alerts(wake)).due.length, 1)
})
test('planner dedup and one-occurrence completion, snooze and undo share Planner storage', async () => {
  const task: Task = {
    id: 'task-repeat',
    title: 'Pay tuition',
    date: '2032-06-08',
    time: '23:59',
    repeat: 'monthly',
    updated: 0,
    lead: 60,
  }
  await writeTask(task)
  await assert.rejects(
    writeTask({ ...task, id: 'task-copy', title: ' pay  tuition ' }),
    DuplicateTask,
  )
  const at = new Date(2032, 5, 8, 23, 59).getTime()
  const r = taskSchedule([task], at).due[0]
  await manageAlert(r, 30)
  const receipts = await reminderReceipts()
  const wake = at + 1800000
  assert.equal(taskSchedule([task], wake - 1, receipts).due.length, 0)
  assert.equal(taskSchedule([task], wake, receipts).due[0].at, wake)
  assert.equal(taskAlarms([task], at, receipts).filter((a) => a.at > at)[0].at, wake)
  const token = await manageAlert(r, 'done')
  assert.equal((await db.tasks.get(task.id))?.doneThrough, task.date)
  await manageAlert(r, 'done', token)
  assert.equal((await db.tasks.get(task.id))?.doneThrough, undefined)
  await writeTask({ ...task, time: '18:30', updated: at })
  assert.equal((await db.tasks.get(task.id))?.time, '18:30')
})
test('private calendar escapes content and respects UTF-8 folding for multiline titles', () => {
  const d = data()[0]
  const title = 'Arts, Bio; School\\Study\r\nATTENDEE:test\n' + 'ማስታወቂያ'.repeat(12)
  const n = { ...d, notice: { ...d.notice, title } }
  const raw = reminderCalendar([n], prefs, start, 'https://example.org', (s) => s, true)
  for (const line of raw.split('\r\n')) assert(Buffer.byteLength(line) <= 75)
  assert(!calendar([n]).includes('ATTENDEE'))
  const named = calendar([n], true)
  assert(named.includes('SUMMARY:Arts\\, Bio\\; School\\\\Study\\nATTENDEE:test\\n'))
  assert(!named.includes('\r\nATTENDEE:'))
  const task = taskCalendar(
    { id: 'task-1', title, date: day, time: '14:45', repeat: 'once', lead: 60, updated: 0 },
    day,
    start,
  )
  assert(!task.includes('\r\nATTENDEE:'))
  assert(task.includes('TRIGGER:-PT60M'))
})
test('push expiration recognizes absent and elapsed subscriptions', () => {
  const subscription = (expirationTime: number | null) => ({ expirationTime }) as PushSubscription
  assert(expired(null))
  assert(expired(subscription(100), 100))
  assert(!expired(subscription(101), 100))
  assert(!expired(subscription(null), 100))
})

test('wrapped source clocks win over repeated dates, while separate same-day cutoffs stay distinct', () => {
  const n = document(
    [
      'Application deadline: March 15, 2027',
      'at 5:00 p.m. EAT.',
      'Submit your forms by March 15, 2027.',
      'Registration deadline: May 24, 2027.',
      'Document submission deadline: May 24, 2027.',
      'Date of issue: January 10, 2027.',
      'Shortlist notification: April 10, 2027.',
      'Eligibility cutoff: April 7, 2027.',
    ].join('\n'),
  )
  const dates = data(n)
  assert.equal(dates[0].clock?.at, Date.UTC(2027, 2, 15, 14))
  assert.deepEqual(
    dates.map((d) => d.role),
    ['deadline', 'results', 'deadline', 'deadline'],
  )
  assert.deepEqual(
    deadlinesFor([n], '').map((d) => d.iso),
    [day, '2027-05-24', '2027-05-24'],
  )
  assert.equal(timelineFor(n).find((e) => e.title.startsWith('Date of issue'))?.kind, 'published')
  assert.equal(timelineFor(n).find((e) => e.title.startsWith('Eligibility'))?.kind, 'eligibility')
  assert.match(calendar(dates), /Document submission deadline/)
  assert.match(calendar(dates), /Registration deadline/)
  assert.equal(new Set(calendar(dates).match(/^UID:.+$/gm)).size, 4)
})
