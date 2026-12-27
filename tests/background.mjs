import { launch, choose, base } from './launch.mjs'
import { generateVAPIDKeys } from 'web-push'
import assert from 'node:assert/strict'
const browser = await launch()
const context = await browser.newContext({
  timezoneId: 'Africa/Addis_Ababa',
  viewport: { width: 390, height: 844 },
})
const changes = []
const errors = []
const publicKey = generateVAPIDKeys().publicKey
const endpoint = 'https://fcm.googleapis.com/wp/isolated-test-placeholder'
let failNext = false
context.on('page', (p) => {
  p.setDefaultTimeout(15000)
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 90)))
})
// No real subscription, scheduled network job, outbound push or permission prompt.
await context.addInitScript((endpoint) => {
  if (!window.isSecureContext || typeof PushManager === 'undefined') return
  Object.defineProperty(Notification, 'permission', { get: () => 'granted' })
  window.received = []
  ServiceWorkerRegistration.prototype.showNotification = async (title, opts) =>
    window.received.push({ title, opts })
  const fake = {
    get endpoint() {
      return endpoint + (localStorage.getItem('rotation') || '')
    },
    get expirationTime() {
      return localStorage.getItem('expired') ? Date.now() - 1000 : null
    },
    unsubscribe: async () => {
      localStorage.removeItem('testSubscribed')
      return true
    },
  }
  PushManager.prototype.subscribe = async (options) => {
    if (!options.userVisibleOnly || options.applicationServerKey.length !== 65)
      throw Error('Missing public key')
    localStorage.removeItem('expired')
    localStorage.setItem('testSubscribed', 'true')
    return fake
  }
  PushManager.prototype.getSubscription = async () =>
    localStorage.getItem('testSubscribed') ? fake : null
}, endpoint)
await context.route('**/api/reminders', async (route) => {
  const req = route.request()
  if (req.method() === 'GET') return route.fulfill({ json: { publicKey } })
  const message = req.postDataJSON()
  changes.push(message)
  if (failNext) {
    failNext = false
    return route.fulfill({ status: 503, json: { error: 'unavailable' } })
  }
  await route.fulfill({ json: { handle: 'test-' + changes.length, ok: true } })
})
const page = await context.newPage()
const button = (name) => page.getByRole('button', { name, exact: true }).first()
const nav = (hash) => page.evaluate((h) => (location.hash = h), hash)
const ready = () => page.getByText('Background alerts are on.').waitFor()
const waiting = () => page.getByText(/Waiting for a connection to update/).waitFor()
const now = Date.parse('2027-03-10T10:00:00+03:00')
const tomorrow = Date.parse('2027-03-12T10:30:00+03:00')
try {
  await context.clock.install({ time: new Date(now) })
  await context.clock.setFixedTime(new Date(now))
  await page.goto(base + '/#new')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 150000 })
  const worker = context.serviceWorkers()[0]
  await choose(page, 'scholarship.pdf')
  await button('Save offline').click()
  await page.locator('.doc-meta .saved').waitFor()
  const id = new URL(page.url()).hash.split('/')[1]
  // A slow first install must not masquerade as a failed scheduler request.
  // Hold only readiness, then release the actual registration without a reload.
  await page.evaluate(() => {
    const sw = navigator.serviceWorker
    const active = sw.ready
    const delayed = new Promise((resolve) => {
      window.finishInstall = () => {
        delete sw.ready
        resolve(active)
      }
    })
    Object.defineProperty(sw, 'ready', { configurable: true, value: delayed })
  })
  await nav('settings/reminders')
  await page.getByText(/Preparing background alerts in this browser/).waitFor()
  await page.clock.fastForward(46000)
  await page.getByText(/Browser setup is taking longer/).waitFor()
  assert.equal(changes.length, 0)
  await page.evaluate(() => window.finishInstall())
  await page.getByText(/Enable device alerts above/).waitFor()
  await button('Enable device alerts').click()
  await button('Enable background alerts').waitFor()
  assert.equal(changes.length, 0)
  await button('Enable background alerts').click()
  await ready()
  assert.equal(changes.length, 1)
  assert.equal(changes[0].endpoint, endpoint)
  assert.deepEqual(Object.keys(changes[0]).sort(), ['action', 'endpoint', 'times'])
  assert.equal(changes[0].times.length, 3)
  assert.ok(!JSON.stringify(changes).includes(id))
  await page.locator('.reminder-settings').screenshot({ path: 'test-results/push-settings.png' })
  await context.setOffline(true)
  await page.locator('.offline-info').waitFor()
  await page.getByLabel('Local time').fill('10:30')
  await button('Save schedule').click()
  await waiting()
  assert.equal(changes.length, 1)
  failNext = true
  await context.setOffline(false)
  await page.getByText(/Background schedule could not update/).waitFor()
  await button('Retry').click()
  await ready()
  assert.equal(changes.length, 3)
  assert.equal(changes[2].previous, 'test-1')
  assert.equal(changes[2].times[0], tomorrow)
  // Dispatch a test push directly to the production worker with no NoticeLens window open.
  await page.goto('about:blank')
  const actual = await worker.evaluate(async (at) => {
    const received = []
    const real = Date.now
    const original = self.registration.showNotification
    self.registration.showNotification = async (title, options) => received.push({ title, options })
    try {
      Date.now = () => at
      for (let n = 0; n < 2; n++) {
        let wait
        const e = new Event('push')
        e.waitUntil = (promise) => {
          wait = promise
        }
        self.dispatchEvent(e)
        await wait
      }
      return received
    } finally {
      Date.now = real
      self.registration.showNotification = original
    }
  }, tomorrow)
  assert.equal(actual.length, 1)
  assert.equal(actual[0].options.data.target, 'notice/' + id + '/dates')
  assert.ok(!JSON.stringify(actual).includes('Scholarship'))
  await context.clock.setFixedTime(new Date(tomorrow + 60000))
  await page.goto(base + '/#overview')
  await page.locator('.reminder-banner').waitFor()
  await nav('settings/reminders')
  await ready()
  assert.equal(await page.evaluate(() => window.received.length), 0)
  assert.equal(changes.length, 3)
  // Exercise the actual notificationclick listener and client routing without
  // waiting for user input on an OS notification.
  await worker.evaluate(async (target) => {
    let result
    const event = new Event('notificationclick')
    event.notification = { close() {}, data: { target } }
    event.waitUntil = (p) => {
      result = p
    }
    self.dispatchEvent(event)
    await result
  }, actual[0].options.data.target)
  await page.locator('.notice-alert-row').first().waitFor()
  assert.equal(new URL(page.url()).hash, '#notice/' + id + '/dates')
  await nav('settings/reminders')
  await ready()
  const rotation = page.waitForRequest(
    (req) => req.method() === 'POST' && req.url().endsWith('/api/reminders'),
  )
  await page.evaluate(() => {
    localStorage.setItem('rotation', '-rotated')
    window.dispatchEvent(new Event('focus'))
  })
  await rotation
  await page.waitForFunction(async () => {
    const request = indexedDB.open('noticelens')
    return new Promise((resolve) => {
      request.onsuccess = () => {
        const db = request.result
        const get = db.transaction('delivery').objectStore('delivery').get('device')
        get.onsuccess = () => {
          db.close()
          resolve(
            get.result?.handle === 'test-4' &&
              !JSON.stringify(get.result).includes('fcm.googleapis.com'),
          )
        }
      }
    })
  })
  assert.equal(changes[3].previous, 'test-3')
  assert.equal(changes[3].endpoint, endpoint + '-rotated')
  assert.deepEqual(changes[3].times, changes[2].times.slice(1))
  await page.evaluate(() => {
    localStorage.setItem('expired', '1')
    window.dispatchEvent(new Event('focus'))
  })
  await page.getByText(/Subscription expired/).waitFor()
  assert.deepEqual(changes[4], { action: 'cancel', handle: 'test-4' })
  await button('Enable background alerts').click()
  await ready()
  assert.equal(changes[5].endpoint, endpoint + '-rotated')
  assert.deepEqual(changes[5].times, changes[3].times)
  await context.setOffline(true)
  await page.locator('.offline-info').waitFor()
  await nav('notices')
  await page.locator('.list-item button').first().click()
  await button('Remove permanently').click()
  await nav('settings/reminders')
  await waiting()
  assert.equal(changes.length, 6)
  await context.setOffline(false)
  await ready()
  assert.deepEqual(changes[6], { action: 'cancel', handle: 'test-6' })
  await button('Turn off background alerts').click()
  await page.waitForFunction(() => !localStorage.getItem('testSubscribed'))
  assert.equal(changes.length, 7)
  await button('Enable background alerts').click()
  await ready()
  await page.evaluate(() => localStorage.setItem('expired', '1'))
  await worker.evaluate(async () => {
    let done
    const event = new Event('pushsubscriptionchange')
    event.waitUntil = (p) => {
      done = p
    }
    self.dispatchEvent(event)
    await done
  })
  await page.getByText(/Subscription expired/).waitFor()
  await button('Enable background alerts').click()
  await ready()
  await context.setOffline(true)
  await page.locator('.offline-info').waitFor()
  await button('Turn off background alerts').click()
  await page.waitForFunction(() => !localStorage.getItem('testSubscribed'))
  assert.equal(changes.length, 7)
  assert.deepEqual(errors, [])
  console.log(
    'Explicit opt-in, time-only schedule, offline changes, retries, closed-page worker, click routing, endpoint rotation, expiry, renewal, duplicate prevention and cancellation passed.',
  )
} catch (error) {
  console.log(
    'Background test view',
    page.url().split('#')[1],
    (await page.locator('body').innerText()).slice(0, 800),
  )
  throw error
} finally {
  await browser.close()
}
