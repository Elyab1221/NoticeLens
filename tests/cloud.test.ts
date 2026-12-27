import 'fake-indexeddb/auto'
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { restoreNotice } from '../lib/local-file'
import { analyzeLocal } from '../lib/analysis'
import { saveNotice, deleteNotice, queueSelection, db, savedNotices } from '../lib/database'
import { reconcile, eraseRemote } from '../lib/cloud/sync'
import { decode, encode, SyncError, type Remote, type Link } from '../lib/cloud/model'
import type { Cloud } from '../lib/cloud/firebase'
import type { Notice } from '../lib/types'

function example() {
  const n = analyzeLocal(
    [
      {
        text: 'School award\nMinimum GPA: 3.5.\nSubmit your transcript by 21 June 2028.',
        ocr: false,
      },
    ],
    // Each simulated upload is a distinct notice, even with the same filename.
    new File(['%PDF-1.7\n%', crypto.randomUUID()], 'private.pdf', { type: 'application/pdf' }),
  )
  return {
    ...n,
    translations: [
      { original: 'Submit your transcript', translated: 'የውጤት ማስረጃዎን ያቅርቡ', target: 'am' as const },
    ],
    opportunity: {
      stage: 'preparing' as const,
      personal: [{ id: 'personal-123', title: 'Check application' }],
    },
  }
}
function pair() {
  const uid = crypto.randomUUID(),
    n = example()
  const link: Link = { uid, id: n.id, rev: 0, seq: 1, title: n.title, backup: false, pending: true }
  return { uid, n, link }
}
// Minimal transactional store for deterministic tests of dropped responses and
// race conditions. Permission checks use the real emulator in cloud-rules.mjs.
function transport() {
  const rows = new Map<string, Remote>()
  const files = new Map<string, File>()
  const api: Cloud = {
    sameOrigin: false,
    finishLogin: async () => ({}),
    hasStorage: true,
    subscribe: () => () => {},
    login: async () => {},
    logout: async () => {},
    async fetchRecords(uid) {
      return [...rows.values()].filter((i) => i.uid === uid)
    },
    async publish(uid, id, entry, base) {
      const prev = rows.get(id)?.rev ?? 0
      if (prev !== base) throw new SyncError('conflict', prev)
      assert.equal(entry.uid, uid)
      rows.set(id, { ...entry, id })
    },
    async upload(_uid, id, file) {
      files.set(id, file)
    },
    async download(_uid, id) {
      const file = files.get(id)
      if (!file) throw new SyncError('file')
      return file
    },
    async removeFile(_uid, id) {
      files.delete(id)
    },
    async erase() {
      rows.clear()
      files.clear()
    },
  }
  return { rows, files, api }
}
const latest = async (id: string) => restoreNotice((await db.notices.get(id))!)
const state = async (uid: string, id: string) => (await db.links.get([uid, id]))!
after(() => db.close())
test('payload round trips only validated notice data and preferences, never device fields or unknown secrets', () => {
  const { uid, n, link } = pair()
  const data = { ...n, owner: uid, localVersion: 7 }
  const remote = { ...encode(link, data), id: n.id }
  const parsed = JSON.parse(remote.body)
  assert.equal(parsed.original, undefined)
  assert.equal(parsed.owner, undefined)
  assert.equal(parsed.localVersion, undefined)
  assert.equal(remote.filename, '')
  assert.equal(encode({ ...link, backup: true }, data).filename, 'private.pdf')
  const result = decode(remote, uid)
  assert.equal(result.kind, 'notice')
  if (result.kind === 'notice') {
    assert.equal(result.notice.owner, uid)
    assert.deepEqual(result.notice.opportunity, n.opportunity)
    assert.deepEqual(result.notice.translations, n.translations)
  }
  assert.throws(() => encode(link, { ...data, apiKey: 'unexpected' } as Notice))
  assert.throws(() => encode(link, { ...data, owner: 'other' }))
  assert.throws(() => decode(remote, 'wrong'))
  assert.throws(() => decode({ ...remote, body: '{}' }, uid))
  assert.throws(() => decode({ ...remote, filename: '../file.pdf' }, uid))
  assert.throws(() => decode({ ...remote, id: crypto.randomUUID() }, uid))
  assert.throws(() =>
    decode(
      { ...remote, body: JSON.stringify({ ...parsed, facts: [{ ...parsed.facts[0], page: 20 }] }) },
      uid,
    ),
  )
  assert.throws(() =>
    decode(
      {
        ...remote,
        body: JSON.stringify({ ...parsed, research: [{ url: 'javascript:alert(1)' }] }),
      },
      uid,
    ),
  )
  assert.throws(
    () =>
      encode(link, {
        ...data,
        translations: Array(4).fill({ original: 'x', translated: 'የ'.repeat(80000), target: 'am' }),
      }),
    (e: unknown) => e instanceof SyncError && e.issue === 'size',
  )
  const settings = { ...link, id: 'settings', prefs: { name: 'ዮናስ', language: 'am' as const } }
  assert.deepEqual(decode({ ...encode(settings), id: 'settings' }, uid), {
    kind: 'preferences',
    prefs: settings.prefs,
  })
})
test('consent binds only selected guest data to the verified user and rejects stale local writes', async () => {
  const { n, uid } = pair(),
    other = example(),
    remote = transport()
  await saveNotice(n, false)
  await saveNotice(other, false)
  await reconcile(remote.api, uid)
  assert.equal(remote.rows.size, 0)
  const initial = await latest(n.id)
  await queueSelection(uid, [n.id], false, { name: 'Hana', language: 'am' })
  assert.ok((await savedNotices())?.some((x) => x.id === other.id))
  assert.ok(!(await savedNotices())?.some((x) => x.id === n.id))
  assert.ok((await savedNotices(uid))?.some((x) => x.id === n.id))
  await assert.rejects(saveNotice(initial, true, uid), /stale/)
  await assert.rejects(queueSelection('other', [n.id], true), /owner/)
  await reconcile(remote.api, uid)
  assert.equal(remote.rows.size, 2)
  assert.equal(remote.rows.has(other.id), false)
  assert.equal(remote.files.size, 0)
  const first = await latest(n.id)
  await saveNotice({ ...first, checked: ['item'] }, true, uid)
  await assert.rejects(saveNotice(first, true, uid), /stale/)
  await assert.rejects(deleteNotice(n.id, uid, first.localVersion), /stale/)
  await reconcile(remote.api, uid)
  assert.deepEqual(JSON.parse(remote.rows.get(n.id)!.body).checked, ['item'])
  assert.equal((await state(uid, n.id)).pending, false)
  await deleteNotice(n.id, uid, (await latest(n.id)).localVersion)
  await reconcile(remote.api, uid)
  assert.equal(remote.rows.get(n.id)!.kind, 'removed')
  assert.equal(remote.rows.get(n.id)!.body, '')
  assert.equal(await state(uid, n.id), undefined)
})
test('a stale revision requires an explicit resolution, and an intervening third edit invalidates that choice', async () => {
  const { n, uid } = pair(),
    { api, rows } = transport()
  await saveNotice(n, false)
  await queueSelection(uid, [n.id], false)
  await reconcile(api, uid)
  const local = await latest(n.id)
  await saveNotice({ ...local, title: 'Local' }, true, uid)
  const update = (rev: number, title: string) => {
    const row = rows.get(n.id)!
    rows.set(n.id, { ...row, rev, body: JSON.stringify({ ...JSON.parse(row.body), title }) })
  }
  update(2, 'Cloud')
  assert.equal((await reconcile(api, uid)).problem, 'conflict')
  assert.equal((await latest(n.id)).title, 'Local')
  assert.equal((await state(uid, n.id)).conflict, 2)
  update(3, 'New cloud')
  assert.equal(
    (
      await reconcile(api, uid, {
        id: n.id,
        version: 2,
        sequence: (await state(uid, n.id)).seq,
        keep: 'local',
      })
    ).problem,
    'conflict',
  )
  assert.equal(rows.get(n.id)?.rev, 3)
  const oldSequence = (await state(uid, n.id)).seq
  await saveNotice({ ...(await latest(n.id)), title: 'Changed while reviewing' }, true, uid)
  assert.equal(
    (await reconcile(api, uid, { id: n.id, version: 3, sequence: oldSequence, keep: 'cloud' }))
      .problem,
    'conflict',
  )
  assert.equal((await latest(n.id)).title, 'Changed while reviewing')
  await reconcile(api, uid, {
    id: n.id,
    version: 3,
    sequence: (await state(uid, n.id)).seq,
    keep: 'cloud',
  })
  assert.equal((await latest(n.id)).title, 'New cloud')
  assert.equal((await state(uid, n.id)).pending, false)
  await saveNotice({ ...(await latest(n.id)), title: 'Keep my edit' }, true, uid)
  update(4, 'Latest remote')
  await reconcile(api, uid)
  await reconcile(api, uid, {
    id: n.id,
    version: 4,
    sequence: (await state(uid, n.id)).seq,
    keep: 'local',
  })
  assert.equal(JSON.parse(rows.get(n.id)!.body).title, 'Keep my edit')
  assert.equal(rows.get(n.id)!.rev, 5)
})
test('in-flight edits remain queued, retry after lost acknowledgment is idempotent', async () => {
  const { n, uid } = pair(),
    { api, rows } = transport()
  await saveNotice(n, false)
  await queueSelection(uid, [n.id], false)
  const publish = api.publish
  api.publish = async (...args) => {
    await publish(...args)
    await saveNotice({ ...(await latest(n.id)), title: 'Edited during sync' }, true, uid)
  }
  await reconcile(api, uid)
  assert.equal((await state(uid, n.id)).pending, true)
  api.publish = async (...args) => {
    await publish(...args)
    throw Error('response lost')
  }
  assert.equal((await reconcile(api, uid)).problem, 'connection')
  assert.equal(rows.get(n.id)!.rev, 2)
  api.publish = publish
  await reconcile(api, uid)
  assert.equal(rows.get(n.id)!.rev, 2)
  assert.equal((await state(uid, n.id)).pending, false)
})
test('cloud erasure preserves device copies and revokes consent for later edits', async () => {
  const { n, uid } = pair(),
    { api, rows } = transport()
  await saveNotice(n, false)
  await queueSelection(uid, [n.id], false)
  await reconcile(api, uid)
  await eraseRemote(api, uid)
  assert.ok(await latest(n.id))
  await saveNotice({ ...(await latest(n.id)), title: 'Local only' }, true, uid)
  await reconcile(api, uid)
  assert.equal(rows.size, 0)
  await queueSelection(uid, [n.id], false)
  await reconcile(api, uid)
  rows.clear()
  await reconcile(api, uid)
  assert.equal(await state(uid, n.id), undefined)
  assert.equal((await latest(n.id)).title, 'Local only')
})

test('a failed original download leaves a readable copy, preserves changes and retries the attachment', async () => {
  const { n, uid, link } = pair(),
    { api, rows } = transport()
  const entry = encode({ ...link, backup: true }, { ...n, owner: uid })
  rows.set(n.id, { id: n.id, ...entry })
  await reconcile(api, uid)
  const text = await latest(n.id)
  assert.equal(text.title, n.title)
  assert.ok(!text.original)
  assert.equal((await state(uid, n.id)).issue, 'file')
  await saveNotice({ ...text, title: 'Edited while file missing' }, true, uid)
  await reconcile(api, uid)
  assert.equal(rows.get(n.id)?.filename, 'private.pdf')
  assert.equal((await state(uid, n.id)).issue, 'file')
  api.download = async () => n.original!
  await reconcile(api, uid)
  assert.equal((await state(uid, n.id)).issue, undefined)
  assert.equal((await latest(n.id)).title, 'Edited while file missing')
  assert.equal((await latest(n.id)).original?.size, n.original!.size)
})

test('fallback PDF bytes stay local during text sync and are restored only for explicit file backup', async () => {
  const { n, uid } = pair()
  const { api, rows, files } = transport()
  const f = n.original!
  const contents = await f.arrayBuffer()
  await db.notices.put({
    ...n,
    original: { name: f.name, type: f.type, lastModified: f.lastModified, contents },
  })
  await queueSelection(uid, [n.id], false)
  await reconcile(api, uid)
  assert.equal(files.size, 0)
  assert.equal(rows.get(n.id)?.filename, '')
  assert.doesNotMatch(rows.get(n.id)!.body, /contents|private\.pdf|%PDF-/)
  const restored = (await savedNotices(uid))?.find((row) => row.id === n.id)
  assert.equal(restored?.original?.name, f.name)
  assert.deepEqual(await restored?.original?.arrayBuffer(), contents)
  await queueSelection(uid, [n.id], true)
  await reconcile(api, uid)
  assert.equal(files.size, 1)
  assert.equal(files.get(n.id)?.name, f.name)
  assert.deepEqual(await files.get(n.id)?.arrayBuffer(), contents)
})
