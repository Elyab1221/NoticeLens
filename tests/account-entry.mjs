// This file must never authenticate against a live Firebase project.
import { base, launch, shot } from './launch.mjs'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
const url = new URL(base)
assert.equal(url.hostname, '127.0.0.1')
const browser = await launch()
const errors = []
const button = (root, name) => root.getByRole('button', { name, exact: true })
async function setup(opts = {}) {
  const context = await browser.newContext({ viewport: { width: 1320, height: 824 }, ...opts })
  const config = await (await context.request.get(base + '/api/account')).json()
  assert.ok(config?.emulator && config.projectId === 'demo-noticelens')
  await context.route(base + '/api/account', (r) =>
    r.fulfill({ json: { ...config, redirectDomain: url.host } }),
  )
  const page = await context.newPage()
  page.setDefaultTimeout(18000)
  page.on('pageerror', (err) => errors.push(err.name))
  return page
}
async function complete(page, email) {
  await page.locator('#add-account-button').waitFor()
  assert.equal(new URL(page.url()).origin, 'http://127.0.0.1:9099')
  await page.waitForLoadState('load')
  await page.locator('#add-account-button button').click()
  await page.locator('#email-input').fill(email)
  await page.locator('#display-name-input').fill('Account test')
  await page.locator('#sign-in').click()
}
try {
  const p = await setup()
  const dialog = p.getByRole('dialog')
  const label = 'Continue with Google'
  let loads = 0,
    popups = 0
  p.on('request', (r) => {
    if (r.url() === base + '/api/account') loads++
  })
  p.on('popup', () => popups++)
  await p.goto(base + '/#home/demo')
  await p.locator('#demo').waitFor()
  assert.equal(loads, 0)
  await button(p, 'Sign in').click()
  await button(dialog, 'Continue without an account').click()
  await dialog.waitFor({ state: 'hidden' })
  assert.equal(new URL(p.url()).hash, '#home/demo')
  await button(p, 'Sign in').click()
  const login = button(dialog, label)
  const [popup] = await Promise.all([p.waitForEvent('popup'), login.click()])
  await popup.locator('#add-account-button').waitFor()
  assert.ok(await login.isDisabled())
  await popup.close()
  await button(dialog, 'Retry in this tab').waitFor()
  assert.equal(new URL(p.url()).hash, '#home/demo')
  await shot(p, 'auth-cancel')
  await button(dialog, 'Retry in this tab').click()
  const email = randomUUID() + '@example.com'
  await complete(p, email)
  await p.waitForURL(base + '/#home/demo')
  await dialog.getByText(email).waitFor()
  await dialog.getByRole('link', { name: 'Manage account' }).click()
  await p.locator('.account-panel').getByText(email).waitFor()
  await p.reload()
  await p.locator('.account-panel').getByText(email).waitFor()
  await p.goto(base + '/#overview')
  await button(p, 'My account').click()
  await dialog.getByText(email).waitFor()
  await button(dialog, 'Sign out').click()
  await button(dialog, 'Confirm').click()
  await button(p, 'Sign in').waitFor()
  assert.equal(popups, 1)
  // A normal desktop session can finish in the popup without moving the page.
  await button(p, 'Sign in').click()
  const [success] = await Promise.all([p.waitForEvent('popup'), login.click()])
  await success.locator('#add-account-button').waitFor()
  await success.waitForLoadState('load')
  await success.getByText(email, { exact: true }).click()
  if (!success.isClosed()) await success.waitForEvent('close')
  await dialog.getByText(email).waitFor()
  assert.equal(new URL(p.url()).hash, '#overview')
  await button(dialog, 'Sign out').click()
  await button(dialog, 'Confirm').click()
  await button(p, 'Sign in').waitFor()
  assert.equal(popups, 2)
  // A blocked popup must redirect once and restore the full reader route.
  const route = '/#notice/example/dates'
  await p.goto(base + route)
  await p.locator('.reader').waitFor()
  await button(p, 'Sign in').click()
  await p.evaluate(() => {
    window.open = () => null
  })
  await login.click()
  const next = randomUUID() + '@example.com'
  await complete(p, next)
  await p.waitForURL(base + route)
  await dialog.getByText(next).waitFor()
  assert.equal(await p.evaluate(() => sessionStorage.getItem('nl:google-return')), null)
  assert.equal(popups, 2)
  await button(dialog, 'Close').click()
  await p.locator('.timeline').waitFor()
  await p.reload()
  await button(p, 'My account').waitFor()
  await button(p, 'My account').click()
  await dialog.getByText(next).waitFor()
  await p.context().close()

  // Synthetic user agents cover our recovery UI, not native app compatibility.
  for (const agent of ['Telegram/10', 'WhatsApp/2']) {
    const embedded = await setup({
      userAgent: agent,
      viewport: { width: 360, height: 820 },
      hasTouch: true,
    })
    await embedded.goto(base)
    // The server-rendered menu is visible before the app can handle clicks.
    await embedded.waitForFunction(() => !!navigator.serviceWorker.controller)
    await button(embedded, 'Open menu').click()
    await button(embedded, 'Sign in').click()
    const d = embedded.getByRole('dialog')
    await d.getByText(/your usual browser/).waitFor()
    assert.equal(await button(d, label).count(), 0)
    await button(d, 'Continue without an account').click()
    await embedded.goto(base + '/#new')
    await embedded.locator('input[type=file]').first().waitFor({ state: 'attached' })
    await embedded.context().close()
  }
  const blocked = await setup()
  await blocked.goto(base + '/#settings')
  await button(blocked, 'Use this tab instead').waitFor()
  await blocked.evaluate(() => {
    const previous = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === 'nl:google-return') throw new DOMException('disabled', 'SecurityError')
      return previous.call(this, key, value)
    }
  })
  await button(blocked, 'Use this tab instead').click()
  await blocked.getByText(/Allow site data/).waitFor()
  assert.equal(new URL(blocked.url()).hash, '#settings')
  await blocked.getByRole('link', { name: 'Continue without an account' }).click()
  await blocked.waitForURL(base + '/#overview')
  assert.deepEqual(errors, [])
  console.log(
    'Account entry, cancellation, blocked popup, return destination, sign-out, embedded browser guidance, storage denial and guest access passed',
  )
} finally {
  await browser.close()
}
