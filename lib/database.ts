import Dexie, { type Table } from 'dexie'
import type { Task } from './planner'
import type { Link, Preferences } from './cloud/model'
import type { Notice } from './types'
import { restoreNotice, storeOriginal, type StoredNotice } from './local-file'
import type { Delivery } from './background-reminders'
import {
  ruleId,
  deadlineChoice,
  deadlinesFor,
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

// Clear stale background alarms in the same transaction as a schedule change.
export function writeTask(task: Task, action: 'save' | 'delete' | 'complete' = 'save') {
  return db.transaction('rw', db.tasks, db.reminders, db.delivery, async () => {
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

// One device-only preference per notice and civil date. Reuse the indexed
// receipt store so deletion, sign-out and cross-tab updates stay atomic.
export function changeDeadlineAlert(date: Deadline, rule?: AlertRule) {
  const { notice, key, iso } = date
  return db.transaction('rw', db.notices, db.reminders, db.delivery, async () => {
    const current = await db.notices.get(notice.id)
    if (
      !current ||
      key !== notice.id + '/' + iso ||
      current.owner !== notice.owner ||
      current.localVersion !== notice.localVersion
    )
      throw Error('stale')
    const id = ruleId(key)
    if (rule) {
      const { enabled, days, time } = reminderPreferences(JSON.stringify(rule))
      await db.reminders.put({ id, noticeId: notice.id, rule: { enabled, days, time } })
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
    const live = current && deadlineChoice(fact, restoreNotice(current))
    if (
      !current ||
      current.owner !== notice.owner ||
      current.localVersion !== notice.localVersion ||
      !live ||
      live.id !== id ||
      live.iso !== choice.iso
    )
      throw Error('stale')
    const prior = selectedDate(live, await db.reminders.get(id))
    if (prior?.iso !== previous?.iso || prior?.source !== previous?.source) throw Error('stale')
    if (next) {
      if (!validSelection(live, next) || next.iso < localDay(new Date())) throw Error('date')
      await db.reminders.put({ id, noticeId: notice.id, confirmed: { quote: fact.quote, ...next } })
    } else {
      await db.reminders.delete(id)
    }
    if (!prior || prior.iso === next?.iso) return

    // Removing one choice must not cancel a different deadline on the same
    // day. Keep custom alert settings when moving a single reminder.
    const key = notice.id + '/' + prior.iso
    const remaining = await db.reminders.where('noticeId').equals(notice.id).toArray()
    const receipts = new Map(remaining.map((r) => [r.id, r]))
    if (deadlinesFor([live.notice], prior.iso, receipts).some((d) => d.key === key)) return
    const oldRule = receipts.get(ruleId(key))
    if (next && oldRule?.rule) {
      const moved = ruleId(notice.id + '/' + next.iso)
      if (!receipts.has(moved)) await db.reminders.put({ ...oldRule, id: moved })
    }
    await db.reminders.delete(ruleId(key))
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

// A write transaction makes the check-and-set atomic across tabs and installed windows.
export function markReminders(reminders: Reminder[], action: 'sent' | 'dismissed') {
  return db.transaction('rw', db.notices, db.tasks, db.reminders, async () => {
    const updated: Reminder[] = []
    for (const r of reminders) {
      const current = await db.reminders.get(r.receipt)
      if (current?.dismissed || current?.[action]) continue
      if (r.task) {
        const saved = await db.tasks.get(r.task.id)
        if (
          !saved ||
          saved.updated !== r.task.updated ||
          (saved.doneThrough && saved.doneThrough >= r.iso)
        )
          continue
      } else if (!(await db.notices.where(':id').equals(r.notice.id).count())) continue
      await db.reminders.put({ ...current, id: r.receipt, noticeId: r.notice.id, [action]: true })
      updated.push(r)
    }
    return updated
  })
}

export async function savedNotices(uid?: string) {
  try {
    const rows = await db.notices
      .orderBy('created')
      .reverse()
      .filter((n) => !n.owner || n.owner === uid)
      .toArray()
    return rows.map(restoreNotice)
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
      await db.notices.put({ ...n, original, owner, localVersion: (n.localVersion || 0) + 1 })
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
