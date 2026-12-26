import { ZodError } from 'zod'
import { db } from '../database'
import { restoreNotice, storeOriginal } from '../local-file'
import { decode, encode, SyncError, type Link, type Remote, type SyncIssue } from './model'
import type { Cloud } from './firebase'
export type Decision = { id: string; version: number; sequence: number; keep: 'local' | 'cloud' }

export function issueOf(error: unknown): SyncIssue {
  if (error instanceof SyncError) return error.issue
  if (error instanceof ZodError || error instanceof SyntaxError) return 'invalid'
  if ((error as { code?: string })?.code === 'permission-denied') return 'permission'
  return 'connection'
}

async function changed(link: Link) {
  const latest = await db.links.get([link.uid, link.id])
  return !latest || latest.rev !== link.rev || latest.seq !== link.seq
}
async function pull(cloud: Cloud, uid: string, record: Remote, before?: Link) {
  const data = decode(record, uid)
  const { id, rev, filename } = record
  const local = await db.notices.get(id)
  if (local && local.owner !== uid) throw new SyncError('permission')
  if (local && !before) throw new SyncError('conflict', rev)
  let needsFile = false
  let file = data.kind === 'notice' ? local?.original : undefined
  if (data.kind === 'notice' && !file && filename) {
    // A missing attachment or a blocked Storage request must never prevent
    // access to the text, sources, deadlines or application progress.
    try {
      file = await cloud.download(uid, id, filename)
    } catch {
      if (before?.rev === rev) throw new SyncError('file')
      needsFile = true
    }
  }
  await storeOriginal(file, (original) =>
    db.transaction('rw', db.notices, db.links, db.delivery, db.reminders, async () => {
      if (before ? await changed(before) : await db.links.get([uid, id])) return
      const fresh = await db.notices.get(id)
      if (fresh?.localVersion !== local?.localVersion || fresh?.owner !== local?.owner) return
      if (data.kind === 'removed') {
        if (fresh) {
          await db.notices.delete(id)
          await db.reminders.where('noticeId').equals(id).delete()
          await db.delivery
            .where('id')
            .equals('device')
            .modify((d) => {
              d.alarms = d.alarms.filter((a) => a.noticeId !== id)
            })
        }
        await db.links.delete([uid, id])
        return
      }
      const next: Link = {
        uid,
        id,
        rev,
        seq: (before?.seq || 0) + 1,
        backup: !!filename,
        issue: needsFile ? 'file' : undefined,
        title: '',
        pending: false,
      }
      if (data.kind === 'preferences') next.prefs = data.prefs
      else {
        const n = data.notice
        next.title = n.title
        await db.notices.put({ ...n, original, localVersion: (fresh?.localVersion || 0) + 1 })
      }
      await db.links.put(next)
    }),
  )
}

async function acknowledge(link: Link, rev: number, backup: boolean, needsFile = false) {
  await db.transaction('rw', db.links, async () => {
    const current = await db.links.get([link.uid, link.id])
    if (!current || current.rev !== link.rev) return
    if (current.seq === link.seq && link.deleted) await db.links.delete([link.uid, link.id])
    else
      await db.links.put({
        ...current,
        rev,
        backup: current.backup || backup,
        pending: current.seq !== link.seq,
        issue: needsFile ? 'file' : undefined,
        conflict: undefined,
        other: undefined,
      })
  })
}
async function push(cloud: Cloud, link: Link, remote?: Remote, force = false) {
  const { id, uid } = link
  const stored = await db.notices.get(id)
  const original = stored && restoreNotice(stored)
  if (await changed(link)) return
  const version = remote?.rev || 0
  const entry = encode(link, original)
  if (remote?.filename && !entry.filename && !link.deleted) entry.filename = remote.filename
  const needsFile = !!entry.filename && !original?.original
  // If a previous client timed out after the server accepted the edit, mark
  // identical data as delivered instead of asking for a spurious conflict.
  if (
    remote &&
    remote.kind === entry.kind &&
    remote.body === entry.body &&
    remote.filename === entry.filename
  ) {
    if (link.deleted && link.backup) await cloud.removeFile(uid, id)
    await acknowledge(link, version, !!remote.filename, needsFile)
    return
  }
  if (link.rev !== version && !force) throw new SyncError('conflict', version)
  if (entry.filename && !remote?.filename) {
    if (!original?.original) throw new SyncError('file')
    await cloud.upload(uid, id, original.original)
  }
  await cloud.publish(uid, id, { ...entry, rev: version + 1 }, version)
  if (link.deleted && (remote?.filename || link.backup)) await cloud.removeFile(uid, id)
  await acknowledge(link, version + 1, !!entry.filename, needsFile)
}

function showOther(link: Link, record?: Remote): Link['other'] {
  if (!record) return { kind: 'erased' }
  try {
    const data = decode(record, link.uid)
    if (data.kind !== 'notice') return { kind: data.kind }
    const n = data.notice
    return {
      kind: 'notice',
      stage: n.opportunity?.stage || 'saved',
      updated: n.updated || n.created,
      checked: n.checked.length,
    }
  } catch {
    return undefined
  }
}
async function flag(link: Link, error: unknown, remote?: Remote) {
  await db.transaction('rw', db.links, async () => {
    if (!(await changed(link)))
      await db.links.put({
        ...link,
        issue: issueOf(error),
        conflict: error instanceof SyncError ? error.conflict : undefined,
        other:
          error instanceof SyncError &&
          error.issue === 'conflict' &&
          error.conflict === (remote?.rev || 0)
            ? showOther(link, remote)
            : undefined,
      })
  })
}
// A device keeps its own version and pending edits until a server transaction
// acknowledges them. Each record resolves independently of other uploads.
export async function reconcile(cloud: Cloud, uid: string, decision?: Decision) {
  const remote = await cloud.fetchRecords(uid)
  const pending = await db.links.where('uid').equals(uid).toArray()
  const local = new Map(pending.map((l) => [l.id, l]))
  const records = new Map(remote.map((r) => [r.id, r]))
  const ids = new Set([...records.keys(), ...local.keys()])
  const completed: string[] = []
  let problem: SyncIssue | undefined
  for (const id of ids) {
    const link = local.get(id)
    const other = records.get(id)
    const choice = decision?.id === id ? decision : undefined
    try {
      if (
        choice &&
        (choice.version !== (other?.rev || 0) ||
          choice.sequence !== link?.seq ||
          link.issue !== 'conflict')
      )
        throw new SyncError('conflict', other?.rev || 0)
      if (choice?.keep === 'cloud' && link) {
        if (other) await pull(cloud, uid, other, link)
        else
          await db.transaction('rw', db.links, async () => {
            if (!(await changed(link))) await db.links.delete([uid, id])
          })
      } else if (link && (link.pending || choice?.keep === 'local')) {
        await push(cloud, link, other, choice?.keep === 'local')
      } else if (
        other &&
        ((link?.rev || 0) < other.rev ||
          (link?.rev === other.rev && link.issue === 'file' && !!other.filename))
      ) {
        if (!link && other.kind === 'removed') continue
        await pull(cloud, uid, other, link)
      } else if (!other && link && link.rev > 0) {
        // A remote erase keeps this device's private copy but revokes upload consent.
        await db.transaction('rw', db.links, async () => {
          if (!(await changed(link))) await db.links.delete([uid, id])
        })
      } else continue
      completed.push(id)
    } catch (e) {
      if (link) await flag(link, e, other)
      problem = issueOf(e)
    }
  }
  return { completed, problem }
}
export async function eraseRemote(cloud: Cloud, uid: string) {
  await cloud.erase(uid)
  await db.links.where('uid').equals(uid).delete()
}
