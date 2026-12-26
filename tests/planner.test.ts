import test from 'node:test'
import assert from 'node:assert/strict'
import {
  occurrence,
  nextDue,
  taskSchedule,
  taskAlarms,
  parseDraft,
  type Task,
} from '../lib/planner'
import { taskCalendar } from '../lib/reminder-calendar'

const task: Task = {
  id: 'task-demo',
  date: '2028-01-31',
  title: 'Internet bill',
  repeat: 'monthly',
  lead: 1440,
  time: '18:00',
  updated: 0,
}
test('Month-end and leap-year dates remain anchored across completion', () => {
  assert.equal(occurrence(task, 1), '2028-02-29')
  assert.equal(occurrence(task, 2), '2028-03-31')
  assert.equal(nextDue({ ...task, doneThrough: '2028-02-29' }, '2028-02-23'), '2028-03-31')
  assert.equal(nextDue(task, '2029-02-02'), '2029-02-28')
  const leap: Task = { ...task, date: '2028-02-29', repeat: 'yearly' }
  assert.equal(occurrence(leap, 1), '2029-02-28')
  assert.equal(nextDue(leap, '2032-02-20'), '2032-02-29')
  assert.equal(nextDue({ ...task, repeat: 'weekly' }, '2028-02-01'), '2028-02-07')
  assert.equal(nextDue({ ...task, repeat: 'daily' }, '2028-02-01'), '2028-02-01')
  assert.equal(nextDue({ ...task, repeat: 'once', doneThrough: task.date }, '2028-01-20'), '')
})
test('early and due alerts share receipts across offline and background modes', () => {
  const before = new Date(2028, 0, 30, 17, 59).getTime()
  const alarm = taskAlarms([task], before)
  const first = taskSchedule([task], before)
  assert.equal(first.next[0].receipt, alarm[0].receipt)
  assert.equal(first.due.length, 0)
  assert.equal(taskSchedule([task], before + 60000).due[0].receipt, alarm[0].receipt)
  assert.equal(
    taskSchedule([task], new Date(2028, 0, 31, 19).getTime()).due[0].receipt,
    alarm[1].receipt,
  )
  assert.equal(
    taskSchedule([{ ...task, doneThrough: task.date }], before).next[0].iso,
    '2028-02-29',
  )
  assert.equal(taskSchedule([{ ...task, updated: before + 120000 }], before + 150000).due.length, 0)
  assert(!JSON.stringify(alarm).includes(task.title))
})
test('draft dates, WhatsApp timestamps, uncertain dates and explicit repeats', () => {
  assert.deepEqual(
    parseDraft('[10:25, 02/01/27] Hana: Internet bill due 15 March 2027 at 6 pm, monthly'),
    {
      title: 'Internet bill',
      date: '2027-03-15',
      dateSource: '15 March 2027',
      time: '18:00',
      repeat: 'monthly',
    },
  )
  assert.equal(parseDraft('Flight on 2027-05-09 at 12:15 am').time, '00:15')
  assert.equal(parseDraft('ስብሰባ ነገ 14:00', new Date(2027, 0, 31)).date, '2027-02-01')
  for (const s of [
    'Booking on 01/02/2028',
    'Cancelled 2028-10-02',
    '2028-01-02 or 2028-01-03',
    '30 February 2028',
    'Renew when ready',
  ])
    assert.equal(parseDraft(s).date, '')
})
test('Recurring messages choose the upcoming occurrence on the device calendar', () => {
  const now = new Date(2027, 11, 20)
  assert.equal(parseDraft('Bill due on the 15th of every month at 6 pm', now).date, '2028-01-15')
  assert.equal(parseDraft('Renew every year on 2 September at 9 am', now).date, '2028-09-02')
  assert.equal(parseDraft('Study group every Friday at 5 pm', now).date, '2027-12-24')
  assert.equal(parseDraft('Room booked for 8 June at 2 pm', now).date, '2028-06-08')
})
test('calendar exports local series with safe title, recurrence and alarms', () => {
  const ics = taskCalendar({ ...task, title: 'Bill, Phone\nATTENDEE:example' }, task.date, 0)
  assert.match(ics, /DTSTART:20280131T180000/)
  assert.match(ics, /RRULE:FREQ=MONTHLY;BYMONTHDAY=31,-1;BYSETPOS=1/)
  assert(!ics.includes('\nATTENDEE:'))
  assert(ics.includes('TRIGGER:-P1D'))
  assert(ics.includes('TRIGGER:PT0S'))
})

test('bracketed scholarship names and dates survive chat cleanup', () => {
  const title = 'Engineering award 2027'
  const pair = 'March 15, 2027 (Megabit 6, 2019 E.C.)'
  for (const line of [
    '[' + title + '] Deadline: ' + pair,
    '[' + pair + '] ' + title,
    '[10:25, 02/01/27] Hana: [' + title + '] Deadline: ' + pair,
    '[02/01/27, 10:25:35 PM] Sami: ' + title + ' — Deadline: ' + pair,
    '[08:12] ' + title + '. Deadline: ' + pair,
    '[08:12] Hana: ' + title + '\nDeadline: ' + pair,
  ]) {
    const draft = parseDraft(line)
    assert.equal(draft.title, title, line)
    assert.equal(draft.date, '2027-03-15', line)
    assert.equal(draft.dateSource, pair)
    assert.equal(draft.time, '')
  }
})
