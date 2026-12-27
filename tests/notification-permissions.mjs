// Run on a desktop with Chrome installed. The browser profile is disposable.
// Use the native request and Chrome's own prompt metric, then apply outcomes
// through the test context. Never touch a user's Chrome profile or preferences.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { base, exe } from './launch.mjs'

const origin = new URL(base).origin
const profile = async (headless) =>
  chromium.launchPersistentContext('', {
    executablePath: exe,
    headless,
    args: ['--disable-os-integration', '--no-default-browser-check', '--window-size=1000,800'],
  })
async function check(state) {
  const c = await profile(state === 'unsupported')
  const p = c.pages()[0]
  p.setDefaultTimeout(12000)
  p.setDefaultNavigationTimeout(60000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.name))
  p.on('request', (r) => {
    if (r.method() === 'POST') errors.push('Unexpected action')
  })
  const btn = (name) => p.getByRole('button', { name, exact: true })
  const section = (name) =>
    p.locator('.reminder-option').filter({ has: p.getByRole('heading', { name }) })
  const device = section(/Device notifications/)
  const bg = section(/Background alerts/)
  try {
    if (state === 'unsupported')
      await c.addInitScript(() => {
        Reflect.deleteProperty(window, 'Notification')
      })
    await p.goto(base + '/#settings/reminders')
    await p.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 150000 })
    await bg.waitFor()
    if (state === 'unsupported') {
      await device.getByText(/unavailable here/).waitFor()
      await bg.getByText(/unavailable in this browser/).waitFor()
      assert.equal(await btn('Enable device alerts').count(), 0)
      console.log('Unsupported browser state via removed API passed')
      return
    }
    const session = await c.newCDPSession(p)
    const prompts = async () => {
      const { histograms } = await session.send('Browser.getHistograms', {
        query: 'Permissions.Prompt.Notifications.ShownInActiveBrowser',
      })
      return histograms.reduce((n, h) => n + h.count, 0)
    }
    const set = async (setting) =>
      session.send('Browser.setPermission', {
        permission: { name: 'notifications' },
        origin,
        setting,
      })
    const enable = btn('Enable device alerts')
    await enable.waitFor()
    assert.equal(await p.evaluate(() => Notification.permission), 'default')
    const config = await (await c.request.get(base + '/api/reminders')).json()
    if (config.publicKey) await bg.getByText(/Enable device alerts above/).waitFor()
    else await bg.getByText(/No push scheduler is configured/).waitFor()
    assert.equal(await prompts(), 0)
    await enable.click()
    for (let i = 0; i < 50 && !(await prompts()); i++) await p.waitForTimeout(100)
    assert.equal(await prompts(), 1)
    assert(await enable.isDisabled())
    console.log('Chrome displayed a native permission prompt after Enable device alerts')
    await set(state)
    if (state === 'granted') {
      await btn('Send test').waitFor()
      assert.equal(await p.evaluate(() => Notification.permission), 'granted')
      // Dismiss any remaining browser chrome after the test permission transition.
      await p.reload()
      await btn('Send test').click()
      await device.getByText(/Test sent to your browser/).waitFor()
      const count = await p.evaluate(async () => {
        const reg = await navigator.serviceWorker.ready
        const items = await reg.getNotifications({ tag: 'nl-test' })
        for (const n of items) n.close()
        return items.length
      })
      console.log(
        'Native showNotification resolved, currently registered test notifications',
        count,
        '(no OS delivery claim)',
      )
      await set('denied')
      await device.getByText(/Notifications are blocked/).waitFor()
      await p.waitForFunction(
        () => JSON.parse(localStorage.getItem('nl:reminders') || '{}').browser === false,
      )
      assert.equal(await device.getByText(/Test sent to/).count(), 0)
      console.log('Revocation while open and stale feedback check passed')
    }
    await device.getByText(/Notifications are blocked/).waitFor()
    await bg.getByText(/blocked in site settings/).waitFor()
    assert.equal(await btn('Enable background alerts').count(), 0)
    assert.equal(await btn('Send test').count(), 0)
    await set('prompt')
    await enable.waitFor()
    assert.equal(await btn('Send test').count(), 0)
    assert.deepEqual(errors, [])
    console.log('Chrome test permission response', state, 'and reset to default passed')
  } finally {
    await c.close()
  }
}
for (const state of ['granted', 'denied', 'unsupported']) await check(state)
