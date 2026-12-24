import test from 'node:test'
import assert from 'node:assert/strict'
import * as webpush from 'web-push'
import {
  sendWake,
  validEndpoint,
  signRun,
  verifyRun,
  PushRequest,
  validTimes,
} from '../lib/push-server'
import { deliverReminders } from '../workflows/reminders'
import { GET, POST } from '../app/api/reminders/route'
import { randomBytes } from 'node:crypto'

const endpoint = 'https://fcm.googleapis.com/wp/isolated-subscription-for-test'
const exampleTimes = [Date.now() + 600000, Date.now() + 86400000]
test('a schedule contains only allowed delivery endpoints and bounded future times', () => {
  const ok = { action: 'schedule', endpoint, times: exampleTimes }
  assert.ok(PushRequest.safeParse(ok).success)
  assert.ok(!PushRequest.safeParse({ ...ok, title: 'never upload a title' }).success)
  assert.ok(!PushRequest.safeParse({ ...ok, times: [] }).success)
  assert.ok(validTimes(exampleTimes, Date.now()))
  assert.ok(!validTimes([1], Date.now()))
  assert.ok(!validTimes([...exampleTimes, exampleTimes[1] + 7000], Date.now()))
  assert.ok(!validTimes([Date.now() + 1000 * 86400000], Date.now()))
  assert.ok(validEndpoint('https://updates.push.services.mozilla.com/wpush/v2/example-example'))
  assert.ok(validEndpoint('https://web.push.apple.com/isolated-subscription'))
  assert.ok(!validEndpoint('https://example.org/not-a-push-service'))
  assert.ok(!validEndpoint('https://fcm.googleapis.com/unrelated-service'))
  assert.ok(!validEndpoint('http://fcm.googleapis.com/wp/invalid-delivery-address'))
  assert.ok(!validEndpoint('https://web.push.apple.com:8081/invalid-delivery-address'))
})
test('a cancellation handle is valid only for its own scheduled run', () => {
  const secret = randomBytes(32).toString('base64url')
  const id = 'wrun_test1234'
  const handle = signRun(id, secret)
  assert.equal(verifyRun(handle, secret), id)
  assert.equal(verifyRun(handle.replace(id, 'wrun_different'), secret), null)
  assert.equal(verifyRun('invalid', secret), null)
})
test('production API contract hides secrets, rejects malformed requests and sends no document data', async () => {
  const before = process.env.NOTICELENS_PUSH
  const keys = webpush.generateVAPIDKeys()
  const config = {
    ...keys,
    cancelKey: randomBytes(32).toString('base64url'),
    subject: 'https://example.org',
  }
  let delivered = 0
  try {
    process.env.NOTICELENS_PUSH = JSON.stringify(config)
    assert.deepEqual(await GET().json(), { publicKey: keys.publicKey })
    const send = (body: unknown, origin = 'https://example.org') => {
      const json = JSON.stringify(body)
      return POST(
        new Request('https://example.org/api/reminders', {
          method: 'POST',
          body: json,
          headers: {
            'content-type': 'application/json',
            host: 'example.org',
            origin,
            'x-noticelens': 'reminders',
            'content-length': String(json.length),
          },
        }),
      )
    }
    const ok = { action: 'schedule', endpoint, times: exampleTimes }
    assert.equal((await send(ok, 'https://other.example.org')).status, 403)
    assert.equal((await send({ ...ok, body: 'document text' })).status, 400)
    assert.equal((await send({ ...ok, times: [0] })).status, 400)
    assert.equal(
      (await send({ action: 'cancel', handle: signRun('wrun_fake-test', 'another-test') })).status,
      403,
    )
    await sendWake(endpoint, async (subscription, payload, options) => {
      const request = webpush.generateRequestDetails(subscription, null, options)
      assert.equal(request.endpoint, endpoint)
      assert.equal(payload, null)
      assert.equal(Number(request.headers['Content-Length']), 0)
      delivered++
      return { statusCode: 201, headers: {}, body: '' }
    })
    // Never make a real delivery from a test.
    assert.equal(delivered, 1)
    await deliverReminders(endpoint, [Date.now() - 3600001])
    assert.equal(delivered, 1)
    delete process.env.NOTICELENS_PUSH
    assert.deepEqual(await GET().json(), { publicKey: null })
    assert.equal((await send(ok)).status, 503)
  } finally {
    if (before === undefined) delete process.env.NOTICELENS_PUSH
    else process.env.NOTICELENS_PUSH = before
  }
})
