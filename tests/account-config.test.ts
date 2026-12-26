import test from 'node:test'
import assert from 'node:assert/strict'
import { GET } from '../app/api/account/route'

// Isolate generated, nonfunctional web client IDs inside this test worker.
test('account bootstrap is uncached, excludes server credentials and fails closed on partial configuration', async () => {
  const keys = [
    'NOTICELENS_EMULATORS',
    'VERCEL',
    'FIREBASE_WEB_API_KEY',
    'FIREBASE_PROJECT_ID',
    'FIREBASE_APP_ID',
    'FIREBASE_STORAGE_BUCKET',
    'GEMINI_API_KEY',
    'FIREBASE_ADMIN_KEY',
  ]
  const before = Object.fromEntries(keys.map((k) => [k, process.env[k]]))
  const env = process.env
  const call = (site = 'app.example') => GET(new Request('https://' + site + '/api/account'))
  try {
    for (const k of keys) delete env[k]
    assert.equal(await call().json(), null)
    env.NOTICELENS_EMULATORS = '1'
    assert.equal(await call().json(), null)
    assert.equal((await call('127.0.0.1').json()).emulator, true)
    env.VERCEL = '1'
    assert.equal(await call('127.0.0.1').json(), null)
    env.FIREBASE_PROJECT_ID = 'demo-students'
    env.FIREBASE_APP_ID = '1:1234567890:web:a1b2c3'
    env.FIREBASE_ADMIN_KEY = 'do-not-return'
    env.GEMINI_API_KEY = 'AIza' + 'x'.repeat(35)
    env.FIREBASE_WEB_API_KEY = env.GEMINI_API_KEY
    assert.equal(await call().json(), null)
    env.FIREBASE_WEB_API_KEY = 'AIza' + 'y'.repeat(35)
    const response = call()
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
    assert.deepEqual(await response.json(), {
      projectId: 'demo-students',
      apiKey: env.FIREBASE_WEB_API_KEY,
      appId: env.FIREBASE_APP_ID,
      authDomain: 'demo-students.firebaseapp.com',
      emulator: false,
    })
    env.FIREBASE_STORAGE_BUCKET = 'http://invalid'
    assert.equal(await call().json(), null)
  } finally {
    for (const k of keys) {
      if (before[k] === undefined) delete env[k]
      else env[k] = before[k]
    }
  }
})
