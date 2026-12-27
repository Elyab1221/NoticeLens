// Only exercise account creation in the local Firebase emulators.
import { launch, base } from './launch.mjs'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'

const url = new URL(base)
assert.equal(url.hostname, '127.0.0.1')
const b = await launch()
const c = await b.newContext({
  viewport: { width: 360, height: 820 },
  isMobile: true,
  hasTouch: true,
})
const p = await c.newPage()
const testUser = randomUUID() + '@example.com'
const button = (name) => p.getByRole('button', { name, exact: true }).first()
const login = button('Continue with Google')
const errors = []
p.on('pageerror', (e) => errors.push(e.name))
p.on('popup', () => errors.push('Unexpected popup'))
p.setDefaultTimeout(18000)
p.setDefaultNavigationTimeout(40000)
try {
  const config = await (await c.request.get(base + '/api/account')).json()
  assert.ok(
    config?.emulator && config.projectId === 'demo-noticelens',
    'Use the local emulator build',
  )
  await c.route(base + '/api/account', (r) =>
    r.fulfill({ json: { ...config, redirectDomain: url.host } }),
  )
  await p.goto(base + '/#settings')
  await p.waitForFunction(() => !!navigator.serviceWorker.controller)
  await p.getByText('Google opens in this tab', { exact: false }).waitFor()
  // A browser back must not leave the button stuck in its loading state.
  await login.click()
  await p.locator('#add-account-button').waitFor()
  assert.equal(new URL(p.url()).origin, 'http://127.0.0.1:9099')
  await p.goBack()
  await login.waitFor()
  await login.click()
  await p.locator('#add-account-button').waitFor()
  assert.equal(new URL(p.url()).origin, 'http://127.0.0.1:9099')
  // The emulator paints its controls before the account form listeners are ready.
  await p.waitForLoadState('load')
  await p.locator('#add-account-button button').click()
  await p.locator('#email-input').fill(testUser)
  await p.locator('#display-name-input').fill('Test student')
  await p.locator('#sign-in').click()
  await p.waitForURL(base + '/#settings')
  await p.locator('.account-panel').getByText(testUser, { exact: true }).waitFor()
  await p
    .locator('.account-panel')
    .getByText(/Last checked/)
    .waitFor()
  assert.equal(await p.evaluate(() => sessionStorage.getItem('nl:google-return')), null)
  await p.reload()
  await p.locator('.account-panel').getByText(testUser, { exact: true }).waitFor()
  await c.setOffline(true)
  await button('Sign out').click()
  await p.getByRole('dialog').getByRole('button', { name: 'Confirm', exact: true }).click()
  await login.waitFor()
  await c.setOffline(false)
  await p.reload()
  await p.getByText('Google opens in this tab', { exact: false }).waitFor()
  assert.equal(await p.locator('.account-panel').getByText(testUser).count(), 0)
  // Unsaved work must survive if the browser refuses the popup.
  const name = p.locator('.settings input[maxlength="48"]').first()
  await name.fill('Unsaved')
  await p.getByText('You have unsaved work.', { exact: false }).waitFor()
  await p.evaluate(() => {
    window.open = () => null
  })
  await login.click()
  await p.getByText('The browser blocked the sign-in window.', { exact: false }).waitFor()
  assert.equal(await name.inputValue(), 'Unsaved')
  assert.equal(new URL(p.url()).hash, '#settings')
  await name.fill('')
  await p.getByText('Google opens in this tab', { exact: false }).waitFor()
  assert.deepEqual(errors, [])
  console.log('Same-tab sign-in, Back, retry, verified login, reload and offline sign-out passed')
} finally {
  await b.close()
}
