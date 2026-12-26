// Connect only to the disposable, loopback demo suite in firebase.json.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} from '@firebase/rules-unit-testing'
import { serverTimestamp, setLogLevel } from 'firebase/firestore'
import { getBytes } from 'firebase/storage'
setLogLevel('silent')
const projectId = 'demo-noticelens'
const env = await initializeTestEnvironment({
  projectId,
  firestore: { host: '127.0.0.1', port: 8080 },
  storage: { host: '127.0.0.1', port: 9199 },
})
const uid = 'rules-' + randomUUID(),
  id = randomUUID()
const own = env.authenticatedContext(uid)
const other = env.authenticatedContext('other-' + randomUUID())
const guest = env.unauthenticatedContext()
const dir = 'users/' + uid + '/records'
const fileDir = 'users/' + uid + '/files'
const collection = (ctx) => ctx.firestore().collection(dir)
const record = (ctx, name = id) => collection(ctx).doc(name)
const file = (ctx, name = id) =>
  ctx.storage('gs://demo-noticelens.appspot.com').ref(fileDir + '/' + name)
const data = {
  uid,
  rev: 1,
  changed: serverTimestamp(),
  kind: 'notice',
  body: '{"title":"Test notice"}',
  filename: 'Application 2027.pdf',
}
const object = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 55])
const meta = { contentType: 'application/pdf' }
let checks = 0
const allow = async (op) => {
  const value = await assertSucceeds(op)
  checks++
  return value
}
const deny = async (op) => {
  await assertFails(op)
  checks++
}
try {
  const ref = record(own)
  await allow(ref.set(data))
  assert.equal((await allow(ref.get())).data().rev, 1)
  assert.equal((await allow(collection(own).get())).size, 1)
  for (const ctx of [other, guest]) {
    await deny(record(ctx).get())
    await deny(collection(ctx).get())
    await deny(record(ctx, randomUUID()).set(data))
    await deny(record(ctx).set({ ...data, rev: 2 }))
    await deny(record(ctx).delete())
  }
  await deny(
    own
      .firestore()
      .doc('users/' + uid)
      .set({ admin: true }),
  )
  await deny(ref.collection('nested').doc(id).set(data))
  await deny(record(own, 'bad').set(data))
  const { filename: _filename, ...missing } = data
  await deny(record(own, randomUUID()).set(missing))
  for (const change of [
    { uid: 'wrong' },
    { uid: 4 },
    { rev: 2 },
    { rev: '1' },
    { rev: 1.5 },
    { rev: 0 },
    { kind: 'invalid' },
    { kind: 'preferences' },
    { admin: true },
    { changed: new Date(0) },
    { body: {} },
    { body: '' },
    { body: 'a'.repeat(850001) },
    { filename: 'file.txt' },
    { filename: 'a/b.pdf' },
    { filename: 7 },
    { filename: 'z'.repeat(256) + '.png' },
    { kind: 'removed' },
  ])
    await deny(record(own, randomUUID()).set({ ...data, ...change }))
  for (const change of [
    { rev: 1 },
    { rev: 3 },
    { uid: 'wrong' },
    { body: [] },
    { unsafe: true },
    { changed: new Date(0) },
  ])
    await deny(ref.set({ ...data, rev: 2, ...change }))
  await allow(ref.set({ ...data, rev: 2, filename: 'file.JPG' }))
  await allow(ref.set({ ...data, rev: 3, kind: 'removed', body: '', filename: '' }))
  const prefs = record(own, 'settings')
  await deny(prefs.set(data))
  await deny(prefs.set({ ...data, kind: 'preferences', filename: '', body: 'a'.repeat(513) }))
  await allow(
    prefs.set({ ...data, kind: 'preferences', filename: '', body: '{"language":"am","name":""}' }),
  )
  await deny(record(other, 'settings').get())
  await allow(prefs.delete())
  console.log('Firestore ownership, validation, revisions and deletion passed ·', checks, 'checks')
  const target = file(own)
  await allow(target.put(object, meta))
  await allow(target.getMetadata())
  assert.deepEqual(new Uint8Array(await allow(getBytes(target))), object)
  assert.equal((await allow(target.parent.listAll())).items.length, 1)
  for (const ctx of [other, guest]) {
    await deny(file(ctx).getMetadata())
    await deny(getBytes(file(ctx)))
    await deny(file(ctx).parent.listAll())
    await deny(file(ctx, randomUUID()).put(object, meta))
    await deny(file(ctx).delete())
  }
  await deny(target.put(object, meta))
  await deny(file(own, 'bad').put(object, meta))
  await deny(file(own, randomUUID()).put(object, { contentType: 'text/html' }))
  await deny(file(own, randomUUID()).put(new Uint8Array(0), meta))
  await deny(file(own, randomUUID()).put(new Uint8Array(12582913), meta))
  await allow(target.delete())
  await allow(ref.delete())
  console.log(
    'Private immutable originals, size limits, types, listing and cleanup passed ·',
    checks,
    'checks total',
  )
} finally {
  await env.cleanup()
}
