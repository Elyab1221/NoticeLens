import { launch, choose, base } from './launch.mjs'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const browser = await launch()
const context = await browser.newContext({
  timezoneId: 'Africa/Addis_Ababa',
  viewport: { width: 1280, height: 860 },
})
const errors = []
let uploads = 0
context.on('request', (r) => {
  if (r.method() === 'POST' && new URL(r.url()).pathname.startsWith('/api/')) uploads++
})
context.on('page', (page) => {
  page.setDefaultTimeout(15000)
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 100)))
})

// Record notifications only inside this test. No OS prompt or real user subscription.
await context.addInitScript(() => {
  if (!('ServiceWorkerRegistration' in window)) return
  window.sent = []
  window.asked = 0
  Object.defineProperty(Notification, 'permission', {
    configurable: true,
    get: () => localStorage.getItem('testPermission') || 'default',
  })
  Notification.requestPermission = async () => {
    window.asked++
    localStorage.setItem('testPermission', 'granted')
    return 'granted'
  }
  ServiceWorkerRegistration.prototype.showNotification = async function (title, options) {
    window.sent.push({ title, options })
  }
})
let p = await context.newPage()
const button = (name) => p.getByRole('button', { name, exact: true }).first()
const nav = (hash) => p.evaluate((h) => (location.hash = h), hash)
const at = (day, time) => new Date('2027-03-' + day + 'T' + time + ':00+03:00')
const date = async (day, time) => {
  await p.clock.setFixedTime(at(day, time))
  await p.evaluate(() => window.dispatchEvent(new Event('focus')))
}
const widthCheck = async () =>
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
try {
  await p.clock.install({ time: at(10, '09:27') })
  await p.goto(base + '/#new')
  await p.waitForFunction(() => !!navigator.serviceWorker.controller)
  await p.locator('.drop').waitFor()
  await choose(p, 'scholarship.pdf')
  await button('Save offline').click()
  await p.waitForSelector('.doc-meta .saved')
  const id = new URL(p.url()).hash.split('/')[1]
  assert.equal(await p.locator('.reminder-banner').count(), 0)
  assert.equal(await p.evaluate(() => window.asked), 0)
  await button('Deadline reminders').click()
  await p.locator('.reminder-list.upcoming a').waitFor()
  await p.getByRole('link', { name: 'Reminder settings' }).click()
  await p.locator('#reminders').waitFor()
  await p
    .locator('.reminder-settings')
    .screenshot({ path: 'test-results/reminder-preferences.png' })
  await p.getByLabel('Custom days before').fill('400')
  await button('Add').click()
  await p.getByText('Choose a whole number from 1 to 365.').waitFor()
  await p.getByLabel('Custom days before').fill('5')
  await button('Add').click()
  await p.getByLabel('Local time').fill('09:30')
  await button('Save schedule').click()
  await p.getByText(/Next reminder · 10 Mar 2027/).waitFor()
  assert.equal(await p.evaluate(() => window.asked), 0)
  await button('Enable device alerts').click()
  await button('Send test').click()
  await p.waitForFunction(() => window.sent.length === 1)
  assert.equal(await p.evaluate(() => window.asked), 1)
  const [download] = await Promise.all([
    p.waitForEvent('download'),
    button('Download calendar reminders').click(),
  ])
  const contents = readFileSync(await download.path(), 'utf8')
  assert.equal(contents.match(/BEGIN:VALARM/g)?.length, 4)
  assert.equal(contents.match(/BEGIN:VEVENT/g)?.length, 1)
  assert.ok(contents.includes('DTSTART;VALUE=DATE:20270315'))
  assert.ok(contents.includes('TRIGGER;VALUE=DATE-TIME:20270310T063000Z'))
  assert.ok(!contents.includes('Scholarship'))
  await context.setOffline(true)
  await p.locator('.offline-info').waitFor()
  await nav('overview')
  await p.locator('.deadline').waitFor()
  await p.clock.fastForward(180000)
  await p.locator('.reminder-banner').waitFor()
  await p.waitForFunction(() => window.sent.length === 2)
  const delivered = await p.evaluate(() => window.sent[1])
  assert.equal(delivered.options.data.target, 'notice/' + id + '/dates')
  assert.ok(!JSON.stringify(delivered).includes('Scholarship'))
  await p.evaluate(() => {
    window.dispatchEvent(new Event('focus'))
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await p.getByRole('button', { name: /^Deadline reminders · 1/ }).click()
  await p.getByRole('dialog').getByText('Due in 5 days').waitFor()
  await p.locator('.dialog').screenshot({ path: 'test-results/reminder-center.png' })
  await p.locator('.dialog .reminder-list').first().locator('a').first().click()
  await p.getByText('Important dates', { exact: true }).first().waitFor()
  await p.locator('.fact.date').first().click()
  await p.locator('.source-text mark').waitFor()
  assert.equal(await p.evaluate(() => window.sent.length), 2)
  await p.locator('.reminder-banner .icon-btn').click()
  await p.locator('.reminder-banner').waitFor({ state: 'detached' })
  await p.reload()
  await p.locator('.fact.date').first().waitFor()
  assert.equal(await p.locator('.reminder-banner').count(), 0)
  assert.equal(await p.evaluate(() => window.sent.length), 0)
  console.log(
    'Custom schedule, anonymous calendar export, offline timer, private notification, evidence and dismissal passed.',
  )
  await p.close()
  p = await context.newPage()
  await p.clock.setFixedTime(at(14, '10:00'))
  await p.goto(base + '/#overview')
  await p.locator('.reminder-banner').getByText('Due tomorrow').waitFor()
  await p.waitForFunction(() => window.sent.length === 1)
  assert.equal(await p.locator('.reminder-banner').count(), 1)
  await p.setViewportSize({ width: 320, height: 680 })
  await widthCheck()
  await nav('settings/reminders')
  await p.locator('.reminder-switch').waitFor()
  assert.equal(await p.getByLabel('Local time').inputValue(), '09:30')
  assert.equal(await button('5 days before').getAttribute('aria-pressed'), 'true')
  await p.locator('.app-bar select').selectOption('am')
  await p.locator('#reminders').getByText('የቀነ ገደብ ማስታወሻዎች').waitFor()
  await widthCheck()
  await p.locator('.reminder-settings').screenshot({ path: 'test-results/reminders-amharic.png' })
  await p.locator('.app-bar select').selectOption('en')
  await p.locator('.reminder-switch').click()
  await p.locator('.reminder-banner').waitFor({ state: 'detached' })
  await p.reload()
  await p.locator('.reminder-switch[aria-checked=false]').waitFor()
  await p.locator('.reminder-switch').click()
  await p.locator('.reminder-banner').waitFor()
  assert.equal(await p.evaluate(() => window.sent.length), 0)
  await date(15, '10:15')
  await p.locator('.reminder-banner').getByText('Due today').waitFor()
  await p.waitForFunction(() => window.sent.length === 1)
  await nav('notices')
  await p.locator('.list-item button').first().click()
  await button('Remove permanently').click()
  await p.locator('.reminder-banner').waitFor({ state: 'detached' })
  await p.locator('.reminder-bell').focus()
  await p.keyboard.press('Enter')
  await p
    .getByRole('dialog')
    .getByText(/No reminders right now/)
    .waitFor()
  await p.keyboard.press('Escape')
  await p.waitForFunction(() => document.activeElement?.classList.contains('reminder-bell'))
  await p.evaluate(() => localStorage.setItem('testPermission', 'denied'))
  await date(15, '11:00')
  await nav('settings')
  await p.getByText(/Notifications are blocked/).waitFor()
  assert.equal(await p.evaluate(() => window.asked), 0)
  assert.equal(uploads, 0)
  assert.deepEqual(errors, [])
  console.log(
    'Offline reopen, catch-up, 320px Amharic, preference persistence, due day, deletion, permission denial and no uploads passed.',
  )
} catch (err) {
  console.log(
    'Last view:',
    p.url().split('#')[1],
    (await p.locator('body').innerText()).slice(0, 430),
  )
  await p.screenshot({ path: 'test-results/reminder-failure.png' })
  throw err
} finally {
  await browser.close()
}
