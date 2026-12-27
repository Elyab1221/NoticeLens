import test from 'node:test'
import assert from 'node:assert/strict'
import { GET } from '../app/api/account/route'
import { GET as firebaseInit } from '../app/%5F%5F/firebase/init.json/route'
import {
  mayRestore,
  signInIssue,
  canFallback,
  safeDestination,
  loginEnvironment,
} from '../lib/cloud/sign-in'

// Isolate generated, nonfunctional web client IDs inside this test worker.
test('account bootstrap is uncached, excludes server credentials and fails closed on partial configuration', async () => {
  const keys = [
    'NOTICELENS_EMULATORS',
    'VERCEL',
    'FIREBASE_WEB_API_KEY',
    'FIREBASE_AUTH_DOMAIN',
    'FIREBASE_PROJECT_ID',
    'FIREBASE_APP_ID',
    'FIREBASE_STORAGE_BUCKET',
    'GEMINI_API_KEY',
    'FIREBASE_ADMIN_KEY',
  ]
  const before = Object.fromEntries(keys.map((k) => [k, process.env[k]]))
  const env = process.env
  const call = (site = 'app.example') => GET(new Request('https://' + site + '/api/account'))
  const helper = (origin = 'https://app.example') =>
    firebaseInit(new Request(origin + '/__/firebase/init.json'))
  try {
    for (const k of keys) delete env[k]
    assert.equal(await call().json(), null)
    env.NOTICELENS_EMULATORS = '1'
    assert.equal(helper('http://127.0.0.1').status, 404)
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
    env.FIREBASE_AUTH_DOMAIN = 'app.example'
    assert.equal((await call().json()).redirectDomain, 'app.example')
    const init = helper()
    assert.equal(init.status, 200)
    assert.equal(init.headers.get('cache-control'), 'private, no-store')
    assert.deepEqual(await init.json(), {
      projectId: 'demo-students',
      apiKey: env.FIREBASE_WEB_API_KEY,
      appId: env.FIREBASE_APP_ID,
      authDomain: 'app.example',
    })
    assert.equal(helper('https://preview.example').status, 404)
    assert.equal(helper('http://app.example').status, 404)
    assert.equal((await call('preview.example').json()).redirectDomain, undefined)
    assert.equal(
      (await GET(new Request('http://app.example/api/account')).json()).redirectDomain,
      undefined,
    )
    env.FIREBASE_STORAGE_BUCKET = 'http://invalid'
    assert.equal(await call().json(), null)
    assert.equal(helper().status, 404)
    delete env.FIREBASE_STORAGE_BUCKET
    env.FIREBASE_WEB_API_KEY = env.GEMINI_API_KEY
    assert.equal(helper().status, 404)
    assert.equal(await helper().text(), '')
  } finally {
    for (const k of keys) {
      if (before[k] === undefined) delete env[k]
      else env[k] = before[k]
    }
  }
})

test('sign-in reports actionable problems without forwarding provider payloads', () => {
  for (const [code, issue] of Object.entries({
    'operation-not-supported-in-this-environment': 'unsupported',
    'popup-blocked': 'popup-blocked',
    'popup-closed-by-user': 'cancelled',
    'unauthorized-domain': 'domain',
    'network-request-failed': 'auth-network',
    'web-storage-unsupported': 'session-storage',
    'operation-not-allowed': 'configuration',
    'too-many-requests': 'rate-limited',
    unrecognized: 'signin',
  }))
    assert.equal(signInIssue({ code: 'auth/' + code, message: 'must not be shown' }), issue)
  assert.equal(signInIssue(null), 'signin')
})
test('restoring a previous account needs a matching viewer or fresh verified result', () => {
  assert.ok(mayRestore('u1', 'u1', {}))
  assert.ok(mayRestore('u2', 'u1', { uid: 'u2' }))
  assert.equal(mayRestore('u1', '', {}), false)
  assert.equal(mayRestore('u1', '', { issue: 'cancelled' }), false)
  assert.equal(mayRestore('u1', 'u2', { uid: 'u3' }), false)
})

test('sign-in fallback respects cancellations, draft protection, and browser limitations', () => {
  assert.equal(loginEnvironment('Chrome', false, false), 'popup')
  assert.equal(loginEnvironment('iPhone', false, false), 'redirect')
  assert.equal(loginEnvironment('Chrome', true, false), 'redirect')
  assert.equal(loginEnvironment('Chrome', false, true), 'redirect')
  for (const agent of ['Telegram 10', 'WhatsApp/2', 'Android; wv) Chrome']) {
    assert.equal(loginEnvironment(agent, false, true), 'embedded')
  }
  for (const issue of ['popup-blocked', 'unsupported'] as const) {
    assert.equal(canFallback(issue, true), true)
    assert.equal(canFallback(issue, false), false)
  }
  for (const issue of ['cancelled', 'session-storage', 'auth-network', 'domain'] as const)
    assert.equal(canFallback(issue, true), false)
  assert.equal(safeDestination('#notice/uuid-1/dates/4'), '#notice/uuid-1/dates/4')
  for (const input of ['https://other.example', '#//other', '#settings?token=x', '#home/../attack'])
    assert.equal(safeDestination(input), '#home')
})
