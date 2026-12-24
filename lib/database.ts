import Dexie, { type Table } from 'dexie'
import type { Notice } from './types'
class NoticeDB extends Dexie {
  notices!: Table<Notice, string>
  constructor() {
    super('noticelens')
    this.version(1).stores({ notices: 'id,created' })
  }
}
export const db = new NoticeDB()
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
