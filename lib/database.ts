import { fingerprint, DuplicateNotice } from './fingerprint'
import Dexie, { type Table } from 'dexie'
import { nextDue, type Task } from './planner'
import type { Link, Preferences } from './cloud/model'
import type { Notice } from './types'
import { restoreNotice, storeOriginal, type StoredNotice } from './local-file'
import type { Delivery } from './background-reminders'
import {
  ruleId,
  reviewChoice,
  datesForNotice,
  doneId,
  localDay,
  selectedDate,
  validSelection,
  type DateSelection,
  type DeadlineChoice,
  reminderPreferences,
  type Reminder,
  type Receipt,
  type AlertRule,
  type Deadline,
} from './reminders'
class NoticeDB extends Dexie {
  notices!: Table<StoredNotice, string>
  links!: Table<Link, [string, string]>
  tasks!: Table<Task, string>
  reminders!: Table<Receipt, string>
  delivery!: Table<Delivery, string>
  constructor() {
    super('noticelens')
    this.version(1).stores({ notices: 'id,created' })
    this.version(2).stores({ reminders: 'id,noticeId' })
    this.version(3).stores({ delivery: 'id' })
    this.version(4).stores({ tasks: 'id' })
    this.version(5).stores({ links: '[uid+id],uid' })
  }
}
export const db = new NoticeDB()
export async function savedTasks() {
  try {
    return await db.tasks.toArray()
  } catch {
    return null
  }
}

export class DuplicateTask extends Error {
  constructor(public readonly existing: Task) {
    super('duplicate-task')
  }
}
function sameTask(a: Task, b: Task) {
  const title = (value: string) => value.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()
  return (
    a.id !== b.id &&
    a.date === b.date &&
    a.time === b.time &&
    a.repeat === b.repeat &&
    title(a.title) === title(b.title)
  )
}
// Clear stale background alarms in the same transaction as a schedule change.
export function writeTask(task: Task, action: 'save' | 'delete' | 'complete' = 'save') {
  return db.transaction('rw', db.tasks, db.reminders, db.delivery, async () => {
    if (action === 'save') {
      const existing = await db.tasks.filter((other) => sameTask(other, task)).first()
      if (existing) throw new DuplicateTask(existing)
    }
    if (action === 'delete') await db.tasks.delete(task.id)
    else await db.tasks.put(task)
    if (action !== 'complete') await db.reminders.where('noticeId').equals(task.id).delete()
    await db.delivery
      .where('id')
      .equals('device')
      .modify((plan) => {
        plan.alarms = plan.alarms.filter((a) => a.noticeId !== task.id)
      })
  })
}
export function deleteNotice(id: string, owner?: string, version?: number) {
  return db.transaction('rw', db.notices, db.links, db.reminders, db.delivery, async () => {
    const current = await db.notices.get(id)
    if (!current || current.owner !== owner || current.localVersion !== version)
      throw Error('stale')
    if (owner) {
      const link = await db.links.get([owner, id])
      if (link) await db.links.put({ ...link, pending: true, deleted: true, seq: link.seq + 1 })
    }
    await db.notices.delete(id)
    await db.delivery
      .where('id')
      .equals('device')
      .modify((plan) => {
        plan.alarms = plan.alarms.filter((a) => a.noticeId !== id)
      })
    await db.reminders.where('noticeId').equals(id).delete()
  })
}

function sameFact(a: Deadline['fact'], b: Deadline['fact']) {
  return a.page === b.page && a.value === b.value && a.quote === b.quote
}
async function noticeReceipts(id: string) {
  return new Map((await db.reminders.where('noticeId').equals(id).toArray()).map((r) => [r.id, r]))
}
// One device-only preference per notice event. Reuse the indexed
// receipt store so deletion, sign-out and cross-tab updates stay atomic.
export function changeDeadlineAlert(date: Deadline, rule?: AlertRule) {
  const { notice, key, iso } = date
  return db.transaction('rw', db.notices, db.reminders, db.delivery, async () => {
    const current = await db.notices.get(notice.id)
    if (!current || current.owner !== notice.owner || current.localVersion !== notice.localVersion)
      throw Error('stale')
    const receipts = await noticeReceipts(notice.id)
    const live = datesForNotice(restoreNotice(current), '', receipts).find(
      (d) => d.key === key && d.iso === iso,
    )
    if (!live || !live.related.some((f) => sameFact(f, date.fact))) throw Error('stale')
    const id = ruleId(key)
    if (rule) {
      const { enabled, days, time } = reminderPreferences(JSON.stringify(rule))
      await db.reminders.put({
        id,
        noticeId: notice.id,
        rule: { enabled, days, time, followSource: !!rule.followSource && !!live.clock },
      })
    } else await db.reminders.delete(id)
    await db.reminders
      .where('id')
      .startsWith(key + '/')
      .delete()
    await db.delivery
      .where('id')
      .equals('device')
      .modify((plan) => {
        plan.alarms = plan.alarms.filter((a) => !a.receipt.startsWith(key + '/'))
      })
  })
}
// A user's calendar choice is a device preference, never a change to
// the quoted deadline. Reject stale dialogs or a different account.
export function confirmDeadline(
  choice: DeadlineChoice,
  next: DateSelection | undefined,
  previous?: DateSelection,
) {
  const { notice, fact, id } = choice
  return db.transaction('rw', db.notices, db.reminders, db.delivery, async () => {
    const current = await db.notices.get(notice.id)
    const saved = current && restoreNotice(current)
    const original = saved?.facts.find((f) => f.kind === 'date' && sameFact(f, fact))
    const live = saved && original && reviewChoice(original, saved)
    if (
      !current ||
      current.owner !== notice.owner ||
      current.localVersion !== notice.localVersion ||
      !live ||
      live.id !== id ||
      live.iso !== choice.iso
    )
      throw Error('stale')
    const before = await noticeReceipts(notice.id)
    const prior = selectedDate(live, before.get(id))
    if (
      prior?.iso !== previous?.iso ||
      prior?.source !== previous?.source ||
      prior?.time !== previous?.time
    )
      throw Error('stale')
    if (next) {
      if (!validSelection(live, next) || next.iso < localDay(new Date())) throw Error('date')
      await db.reminders.put({ id, noticeId: notice.id, confirmed: { quote: fact.quote, ...next } })
    } else {
      await db.reminders.delete(id)
    }
    if (!prior || (prior.iso === next?.iso && prior.time === next.time)) return
    const matching = (d: Deadline) => d.related.some((f) => sameFact(f, fact))
    const old = datesForNotice(live.notice, '', before).find(matching)
    if (!old) return
    const { key } = old
    // Preserve a schedule shared by two references to the same event.
    const after = await noticeReceipts(notice.id)
    const dates = datesForNotice(live.notice, '', after)
    if (dates.some((d) => d.key === key && (!matching(d) || d.related.length > 1))) return
    const replacement = dates.find(matching)
    const oldRule = before.get(ruleId(key))
    if (replacement && oldRule?.rule && !replacement.rule) {
      await db.reminders.put({ ...oldRule, id: ruleId(replacement.key) })
    }
    await db.reminders.delete(doneId(key))
    if (replacement?.key !== key) await db.reminders.delete(ruleId(key))
    await db.reminders
      .where('id')
      .startsWith(key + '/')
      .delete()
    await db.delivery
      .where('id')
      .equals('device')
      .modify((plan) => {
        plan.alarms = plan.alarms.filter((a) => !a.receipt.startsWith(key + '/'))
      })
  })
}

export async function reminderReceipts() {
  try {
    return new Map((await db.reminders.toArray()).map((r) => [r.id, r]))
  } catch {
    return null
  }
}

export type BellAction = 'dismiss' | 'done' | 'reopen' | number
export type BellUndo = { event: Reminder; id: string; token: string; before?: Receipt }
export function manageAlert(event: Reminder, action: BellAction, undo?: BellUndo) {
  return db.transaction('rw', db.notices, db.tasks, db.reminders, db.delivery, async () => {
    const { notice, task, receipt, iso } = event
    const complete = action === 'done' || action === 'reopen'
    const key = task ? task.id + '/' + iso : event.key
    const id = complete ? doneId(key) : receipt
    const before = await db.reminders.get(id)
    const token = crypto.randomUUID()
    if (undo && (undo.id !== id || before?.actionId !== undo.token)) throw Error('stale')
    const base = { id, noticeId: notice.id, actionId: token }
    const saved = task ? await db.tasks.get(task.id) : undefined
    if (task) {
      if (
        !saved ||
        saved.updated !== task.updated ||
        (!undo && saved.doneThrough !== task.doneThrough)
      )
        throw Error('stale')
      if (complete) {
        const reopening = action === 'reopen' || !!undo
        if (reopening ? saved.doneThrough !== iso : nextDue(saved, localDay(new Date())) !== iso)
          throw Error('stale')
        await db.tasks.update(task.id, { doneThrough: reopening ? before?.priorDone : iso })
      }
    } else {
      const row = await db.notices.get(notice.id)
      if (!row || row.owner !== notice.owner || row.localVersion !== notice.localVersion)
        throw Error('stale')
      const status = await db.reminders.get(doneId(key))
      if (!!status?.completed !== ((!!undo && complete) || action === 'reopen'))
        throw Error('stale')
    }
    if (undo) {
      if (undo.before) await db.reminders.put(undo.before)
      else await db.reminders.delete(id)
    } else if (action === 'reopen') await db.reminders.delete(id)
    else if (action === 'done')
      await db.reminders.put({ ...base, completed: true, priorDone: saved?.doneThrough })
    else {
      if (before?.dismissed || (before?.snoozedUntil && before.snoozedUntil !== event.at))
        throw Error('stale')
      if (action === 'dismiss') await db.reminders.put({ ...before, ...base, dismissed: true })
      else {
        if (![10, 30, 60].includes(action)) throw Error('time')
        const snoozedUntil = Math.max(Date.now(), event.at) + action * 60000
        await db.reminders.put({ ...base, snoozedUntil })
      }
    }
    await db.delivery
      .where('id')
      .equals('device')
      .modify((plan) => {
        plan.alarms = plan.alarms.filter((a) =>
          complete ? !a.receipt.startsWith(key + '/') : a.receipt !== receipt,
        )
      })
    return { event, id, token, before }
  })
}

// A write transaction makes the check-and-set atomic across tabs and installed windows.
export function markReminders(reminders: Reminder[], action: 'sent' | 'dismissed') {
  return db.transaction('rw', db.notices, db.tasks, db.reminders, async () => {
    const updated: Reminder[] = []
    for (const r of reminders) {
      const current = await db.reminders.get(r.receipt)
      if (
        current?.dismissed ||
        current?.[action] ||
        (current?.snoozedUntil && current.snoozedUntil !== r.at)
      )
        continue
      if (r.task) {
        const saved = await db.tasks.get(r.task.id)
        if (
          !saved ||
          saved.updated !== r.task.updated ||
          (saved.doneThrough && saved.doneThrough >= r.iso)
        )
          continue
      } else if (
        !(await db.notices.where(':id').equals(r.notice.id).count()) ||
        (await db.reminders.get(doneId(r.key)))?.completed
      )
        continue
      await db.reminders.put({ ...current, id: r.receipt, noticeId: r.notice.id, [action]: true })
      updated.push(r)
    }
    return updated
  })
}

// A rejected browser API call is not a successful delivery.
export function releaseAlerts(rows: Reminder[]) {
  return db.transaction('rw', db.reminders, async () => {
    for (const r of rows) {
      const entry = await db.reminders.get(r.receipt)
      if (entry?.sent && !entry.dismissed && (!entry.snoozedUntil || entry.snoozedUntil === r.at))
        await db.reminders.update(r.receipt, { sent: false })
    }
  })
}
export async function savedNotices(uid?: string) {
  try {
    const rows = await db.notices
      .orderBy('created')
      .reverse()
      .filter((n) => !n.owner || n.owner === uid)
      .toArray()
    const notices = rows.map(restoreNotice)
    // Index older originals one at a time, outside transactions. A missing
    // file must never prevent reading a saved notice or its reminders.
    for (const n of notices) {
      if (n.fingerprint || !n.original) continue
      try {
        const hash = await fingerprint(n.original)
        n.fingerprint = hash
        await db.notices
          .where(':id')
          .equals(n.id)
          .modify((live) => {
            if (
              !live.fingerprint &&
              live.original &&
              live.owner === n.owner &&
              live.localVersion === n.localVersion
            )
              live.fingerprint = hash
          })
      } catch {
        /* An evicted original can still have saved text. */
      }
    }
    return notices
  } catch {
    return null
  }
}
export const bytesOf = (n: Notice) =>
  (n.original?.size || 0) + new Blob([JSON.stringify({ ...n, original: undefined })]).size
export function readableBytes(bytes: number, t: import('./types').T = (en) => en) {
  if (bytes < 1024) return bytes + t(' B', ' ባይት')
  if (bytes < 1048576) return Number((bytes / 1024).toFixed(1)) + t(' KB', ' ኪሎባይት')
  if (bytes < 1024 ** 3) return (bytes / 1048576).toFixed(1) + t(' MB', ' ሜጋባይት')
  return (bytes / 1024 ** 3).toFixed(1) + t(' GB', ' ጊጋባይት')
}
export function setting(key: string) {
  try {
    return localStorage.getItem('nl:' + key) || ''
  } catch {
    return ''
  }
}
export function setSetting(key: string, value: string) {
  try {
    localStorage.setItem('nl:' + key, value)
    return true
  } catch {
    return false
  }
}

export async function saveNotice(n: Notice, alreadySaved: boolean, uid?: string) {
  const hash = n.original
    ? alreadySaved && n.fingerprint
      ? n.fingerprint
      : await fingerprint(n.original)
    : undefined
  await storeOriginal(n.original, (original) =>
    db.transaction('rw', db.notices, db.links, async () => {
      const current = await db.notices.get(n.id)
      if (
        !!current !== alreadySaved ||
        current?.localVersion !== n.localVersion ||
        current?.owner !== n.owner ||
        (n.owner && n.owner !== uid)
      )
        throw Error('stale')
      const owner = alreadySaved ? n.owner : uid
      if (!current && hash) {
        // Include a second tab saving the same upload under the same write lock.
        const match = await db.notices
          .filter((row) => (!row.owner || row.owner === uid) && row.fingerprint === hash)
          .first()
        if (match) throw new DuplicateNotice(match.id)
      }
      await db.notices.put({
        ...n,
        original,
        fingerprint: hash,
        owner,
        localVersion: (n.localVersion || 0) + 1,
      })
      if (owner) {
        const link = await db.links.get([owner, n.id])
        if (link)
          await db.links.put({
            ...link,
            title: n.title,
            seq: link.seq + 1,
            pending: true,
            deleted: false,
            issue: link.issue === 'conflict' ? link.issue : undefined,
          })
      }
    }),
  )
}
// Selection is the sole route from unlinked device data into the sync queue.
export async function queueSelection(
  uid: string,
  selected: string[],
  backup: boolean,
  prefs?: Preferences,
) {
  await db.transaction('rw', db.notices, db.links, async () => {
    for (const id of selected) {
      const n = await db.notices.get(id)
      if (!n || (n.owner && n.owner !== uid)) throw Error('owner')
      const before = await db.links.get([uid, id])
      if (before?.deleted || before?.issue === 'conflict') throw Error('conflict')
      if (!n.owner)
        await db.notices.put({ ...n, owner: uid, localVersion: (n.localVersion || 0) + 1 })
      await db.links.put({
        uid,
        id,
        title: n.title,
        pending: true,
        rev: before?.rev || 0,
        seq: (before?.seq || 0) + 1,
        backup: !!(before?.backup || (backup && n.original)),
      })
    }
    if (prefs) {
      const before = await db.links.get([uid, 'settings'])
      await db.links.put({
        ...before,
        uid,
        id: 'settings',
        title: '',
        prefs,
        pending: true,
        rev: before?.rev || 0,
        seq: (before?.seq || 0) + 1,
        backup: false,
      })
    }
  })
}
