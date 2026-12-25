import Dexie, { type Table } from 'dexie'
import type { Task } from './planner'
import type { Notice } from './types'
import type { Delivery } from './background-reminders'
import type { Reminder, Receipt } from './reminders'
class NoticeDB extends Dexie {
  notices!: Table<Notice, string>
  tasks!: Table<Task, string>
  reminders!: Table<Receipt, string>
  delivery!: Table<Delivery, string>
  constructor() {
    super('noticelens')
    this.version(1).stores({ notices: 'id,created' })
    this.version(2).stores({ reminders: 'id,noticeId' })
    this.version(3).stores({ delivery: 'id' })
    this.version(4).stores({ tasks: 'id' })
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
export function deleteNotice(id: string) {
  return db.transaction('rw', db.notices, db.reminders, db.delivery, async () => {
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

export async function savedNotices() {
  try {
    return await db.notices.orderBy('created').reverse().toArray()
  } catch {
    return null
  }
}
export const bytesOf = (n: Notice) =>
  (n.original?.size || 0) + new Blob([JSON.stringify({ ...n, original: undefined })]).size
export function readableBytes(bytes: number) {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1048576) return Math.ceil(bytes / 1024) + ' KB'
  return (bytes / 1048576).toFixed(1) + ' MB'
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
