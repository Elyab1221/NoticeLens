import { base, launch, choose, shot } from './launch.mjs'
import { initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'

assert.equal(new URL(base).hostname, '127.0.0.1', 'Run only against loopback emulators')
const config = await (await fetch(base + '/api/account')).json()
assert.equal(config?.emulator, true)
assert.equal(config?.projectId, 'demo-noticelens')
const browser = await launch()
async function backupObjects(uid) {
  const env = await initializeTestEnvironment({
    projectId: 'demo-noticelens',
    storage: { host: '127.0.0.1', port: 9199 },
  })
  try {
    const folder = env
      .authenticatedContext(uid)
      .storage('gs://demo-noticelens.appspot.com')
      .ref('users/' + uid + '/files')
    return (await folder.listAll()).items.length
  } finally {
    await env.cleanup()
  }
}
const pages = []
const errors = []
const person = 'student-' + randomUUID().slice(0, 8) + '@example.test'
const other = 'other-' + randomUUID().slice(0, 8) + '@example.test'
const btn = (p, name) => p.getByRole('button', { name, exact: true }).first()
const panel = (p) => p.locator('.account-panel')
const row = (p) =>
  p.locator('.opportunity-row').filter({ hasText: 'University Scholarship Notice' })
const syncRow = (p) =>
  p.locator('.sync-results li').filter({ hasText: 'University Scholarship Notice' })
const route = async (p, r) => {
  await p.locator('nav a[href="#' + r + '"]').click()
  await p.locator('nav a[href="#' + r + '"][aria-current="page"]').waitFor()
}
const confirm = async (p, name = 'Confirm') =>
  p.getByRole('dialog').getByRole('button', { name, exact: true }).click()
const sync = async (p) => {
  const checked = p.waitForResponse(
    (r) => r.url().startsWith('http://127.0.0.1:8080/') && r.request().method() === 'POST',
  )
  await btn(p, 'Sync now').click()
  await checked
  await p.waitForFunction(
    () => !document.querySelector('.account-panel [role=status]')?.textContent?.includes('Syncing'),
  )
}
async function device(path = 'settings', dark = false) {
  const c = await browser.newContext({
    viewport: { width: 1376, height: 900 },
    colorScheme: dark ? 'dark' : 'light',
    reducedMotion: 'reduce',
  })
  const p = await c.newPage()
  p.setDefaultTimeout(20000)
  pages.push(p)
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 150)))
  p.on('request', (r) => {
    const u = new URL(r.url())
    if (u.protocol === 'https:' && !['apis.google.com', 'www.gstatic.com'].includes(u.hostname))
      errors.push('Unexpected service ' + u.hostname)
  })
  await p.goto(base + '/#' + path)
  await p.waitForFunction(() => !!navigator.serviceWorker.controller)
  return p
}
async function login(p, email, isNew = false) {
  const [popup] = await Promise.all([
    p.waitForEvent('popup'),
    btn(p, 'Continue with Google').click(),
  ])
  await popup.locator('#add-account-button').waitFor()
  assert.equal(new URL(popup.url()).origin, 'http://127.0.0.1:9099')
  await popup.waitForLoadState('load')
  if (isNew) {
    await popup.locator('#add-account-button button').click()
    await popup.locator('#email-input').fill(email)
    await popup.locator('#display-name-input').fill('Test student')
    await popup.locator('#sign-in').click()
  } else await popup.getByText(email, { exact: true }).click()
  await panel(p).getByText(email, { exact: true }).waitFor()
  await panel(p)
    .getByText(/Last checked/)
    .waitFor()
}
async function logout(p) {
  await btn(p, 'Sign out').click()
  await confirm(p)
  await panel(p).getByText('Continue without an account').waitFor()
}
async function stage(p, value) {
  await row(p).locator('select').selectOption(value)
  await p.waitForFunction(
    (v) =>
      [...document.querySelectorAll('.opportunity-row')].some(
        (r) =>
          r.textContent.includes('University Scholarship Notice') &&
          r.querySelector('select').value === v,
      ),
    value,
  )
}
async function assertStage(p, value) {
  await row(p).waitFor()
  assert.equal(await row(p).locator('select').inputValue(), value)
}
async function selected(p) {
  await btn(p, 'Sync selected').click()
  await confirm(p)
}
async function synced(p) {
  await syncRow(p)
    .getByText(/^Synced/)
    .waitFor()
}
async function verifyStorage(p) {
  const status = await p.evaluate(async () => {
    const names = await caches.keys()
    const urls = (
      await Promise.all(
        names.map(async (key) => (await (await caches.open(key)).keys()).map((r) => r.url)),
      )
    ).flat()
    const secretKeys = Object.keys(localStorage).some((k) =>
      /apiKey|demo-web-client|firebase:authUser/i.test(k + localStorage[k]),
    )
    return {
      secretKeys,
      badCache: urls.some(
        (url) =>
          url.includes('/api/') ||
          !url.startsWith(location.origin) ||
          url.includes('demo-web-client'),
      ),
    }
  })
  assert.deepEqual(status, { secretKeys: false, badCache: false })
}

try {
  const a = await device('new', true)
  await choose(a, 'scholarship.pdf')
  await btn(a, 'Eligibility').click()
  await a.getByLabel('Your GPA on the same scale').fill('3.7')
  await btn(a, 'Save notice and answers').click()
  await a.locator('.doc-meta .saved').waitFor()
  await btn(a, 'Checklist').click()
  await btn(a, 'Add personal task').click()
  await a.getByLabel('Task title').fill('Review transcript')
  await a.getByLabel('Personal deadline').fill('2027-02-18')
  await a.getByLabel('My notes').fill('Ask the registrar')
  await btn(a, 'Save changes').click()
  await a.getByText('Review transcript').first().waitFor()
  await btn(a, 'Research').click()
  await btn(a, 'Add source').click()
  await a.getByLabel('Source URL').fill('https://scholarship.example/applications')
  await a.getByLabel('Page title').fill('Fixture source')
  await a.getByLabel('Original excerpt').fill('Application deadline: 20 March 2027.')
  await btn(a, 'Save source').click()
  await a.getByText('Possible deadline conflict').waitFor()
  for (const file of ['school.pdf', 'admission.pdf']) {
    await route(a, 'new')
    await choose(a, file)
    await btn(a, 'Save offline').click()
    await a.locator('.doc-meta .saved').waitFor()
  }
  await route(a, 'settings')
  await a.getByLabel('First name (optional)').fill('Hana')
  await btn(a, 'Save preferences').click()
  await login(a, person, true)
  const uid = await a.evaluate(() => localStorage.getItem('nl:viewer'))
  assert.ok(uid)
  assert.equal(await a.locator('fieldset.sync-items input').count(), 3)
  assert.equal(await a.locator('.sync-results li').count(), 0)
  assert.equal(await a.locator('.sync-items input:checked').count(), 0)
  await a.getByLabel(/University Scholarship Notice/).check()
  await a.getByLabel(/Sync my first name/).check()
  await shot(a, 'account-selection')
  await btn(a, 'Sync selected').click()
  await btn(a, 'Cancel').click()
  await sync(a)
  assert.equal(await a.locator('.sync-results li').count(), 0)
  await selected(a)
  await synced(a)
  await a
    .locator('.sync-results li')
    .filter({ hasText: 'Preferences' })
    .getByText('Synced')
    .waitFor()
  assert.equal(
    await syncRow(a)
      .getByText(/Original backed up/)
      .count(),
    0,
  )
  console.log(
    'Guest sign-in, no automatic uploads, cancel, selected records and preferences passed',
  )

  assert.equal(await backupObjects(uid), 0)
  const b = await device()
  await login(b, person)
  await synced(b)
  assert.equal(await b.getByLabel('First name (optional)').inputValue(), 'Hana')
  await route(b, 'opportunities')
  await row(b).waitFor()
  assert.equal(await b.locator('.opportunity-row').count(), 1)
  await row(b).locator('.roadmap-link').click()
  await b.getByText('Ask the registrar').waitFor()
  await b.locator('.source-text').waitFor()
  assert.equal(await b.locator('.preview a[download]').count(), 0)
  await btn(b, 'Eligibility').click()
  assert.equal(await b.getByLabel('Your GPA on the same scale').inputValue(), '3.7')
  await btn(b, 'Research').click()
  await b.getByText('Possible deadline conflict').waitFor()
  await route(b, 'settings')
  await a.getByLabel(/Back up selected original/).check()
  await a.getByLabel(/University Scholarship Notice/).check()
  await selected(a)
  await syncRow(a)
    .getByText(/Original backed up/)
    .waitFor()
  await sync(b)
  await syncRow(b)
    .getByText(/Original backed up/)
    .waitFor()
  await route(b, 'opportunities')
  await row(b).locator('h2 a').click()
  await b.locator('.reader canvas:visible').waitFor()
  assert.equal(await b.locator('.preview a[download]').getAttribute('download'), 'scholarship.pdf')
  console.log(
    'Second device, text-only migration, research, answers, notes and original opt-in passed',
  )

  await b.context().setOffline(true)
  await btn(b, 'Checklist').click()
  await b.locator('.task input').first().check()
  await b.locator('.task.done').first().waitFor()
  await route(b, 'opportunities')
  await stage(b, 'preparing')
  await b
    .locator('.side-foot')
    .getByText(/Changes waiting/)
    .waitFor()
  await b.reload()
  await b
    .locator('.side-foot')
    .getByText(/Changes waiting/)
    .waitFor()
  await assertStage(b, 'preparing')
  await row(b).locator('.roadmap-link').click()
  await b.locator('.task.done').first().waitFor()
  await route(b, 'settings')
  await shot(b, 'account-offline')
  await b.context().setOffline(false)
  await synced(b)
  await sync(a)
  await route(a, 'opportunities')
  await assertStage(a, 'preparing')
  await row(a).locator('.roadmap-link').click()
  await a.locator('.task.done').first().waitFor()
  console.log('Offline restart, queued status and checklist, automatic reconnect sync passed')

  await route(b, 'opportunities')
  await b.context().setOffline(true)
  await stage(b, 'ready')
  await route(a, 'opportunities')
  await stage(a, 'submitted')
  await route(a, 'settings')
  await synced(a)
  await b.context().setOffline(false)
  await route(b, 'settings')
  await btn(b, 'Use cloud version').waitFor()
  await b.setViewportSize({ width: 375, height: 812 })
  await shot(b, 'account-conflict')
  assert.ok(await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await btn(b, 'Use cloud version').click()
  await confirm(b)
  await synced(b)
  await route(b, 'opportunities')
  await assertStage(b, 'submitted')
  await b.setViewportSize({ width: 1376, height: 900 })
  await verifyStorage(b)
  console.log(
    'Conflict shown before replacing a stale local edit, explicit cloud choice and static-only caches passed',
  )

  assert.equal(await backupObjects(uid), 1)
  await route(b, 'settings')
  await b.context().setOffline(true)
  await b.reload()
  await logout(b)
  await b.context().setOffline(false)
  await b.reload()
  await btn(b, 'Continue with Google').waitFor()
  await route(b, 'opportunities')
  await b.getByText('Start with an announcement').waitFor()
  await route(b, 'settings')
  await login(b, other, true)
  assert.equal(await b.locator('.sync-results li').count(), 0)
  await route(b, 'opportunities')
  await b.getByText('Start with an announcement').waitFor()
  await route(b, 'settings')
  // Reproduce a background refresh starting just before React can
  // disable the confirmation. The user's confirmed sign-out must win.
  await btn(b, 'Sign out').click()
  const exitButton = b.getByRole('dialog').getByRole('button', {
    name: 'Confirm',
    exact: true,
    disabled: false,
  })
  await exitButton.evaluate((el) => {
    window.dispatchEvent(new Event('focus'))
    el.click()
  })
  await panel(b).getByText('Continue without an account').waitFor()
  assert.equal(await b.evaluate(() => !!localStorage.getItem('nl:viewer')), false)
  await login(b, person)
  await synced(b)
  console.log(
    'Offline sign-out, sync during sign-out, different user isolation and re-authentication passed',
  )

  await a.getByLabel(/Bale University|Undergraduate Admission/).check()
  await selected(a)
  await a
    .locator('.sync-results li')
    .filter({ hasText: /Bale University|Undergraduate Admission/ })
    .getByText('Synced')
    .waitFor()
  await sync(b)
  await route(b, 'opportunities')
  const admission = b
    .locator('.opportunity-row')
    .filter({ hasText: /Bale University|Undergraduate Admission/ })
  await admission.locator('h2 a').click()
  await btn(b, 'Remove notice').click()
  await b
    .getByRole('dialog')
    .getByText(/Deletion will also sync/)
    .waitFor()
  await btn(b, 'Remove permanently').click()
  await route(b, 'settings')
  await b
    .locator('.sync-results li')
    .filter({ hasText: /Bale University|Undergraduate Admission/ })
    .waitFor({ state: 'detached' })
  await sync(a)
  await a
    .locator('.sync-results li')
    .filter({ hasText: /Bale University|Undergraduate Admission/ })
    .waitFor({ state: 'detached' })
  await btn(a, 'Delete cloud data').click()
  await confirm(a, 'Delete permanently')
  await a.getByText(/Cloud data deleted/).waitFor()
  assert.equal(await backupObjects(uid), 0)
  assert.equal(await a.locator('.sync-results li').count(), 0)
  await route(a, 'opportunities')
  await row(a).waitFor()
  await route(a, 'settings')
  await logout(a)
  await route(a, 'opportunities')
  await a.getByText('School Announcement', { exact: true }).waitFor()
  assert.equal(await row(a).count(), 0)
  // Finish both sessions before checking the retained data in an empty profile.
  await Promise.all([a.context().close(), b.context().close()])
  const clean = await device()
  await login(clean, person)
  assert.equal(await clean.locator('.sync-results li').count(), 0)
  await route(clean, 'opportunities')
  await clean.getByText('Start with an announcement').waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'Deletion propagation, local guest copy, account cloud erasure and fresh-device check passed',
  )
} catch (error) {
  for (const [i, p] of pages.entries()) {
    if (p.isClosed()) continue
    await shot(p, 'cloud-failure-' + i).catch(() => {})
    console.log(
      i,
      new URL(p.url()).hash.split('/')[0],
      await panel(p)
        .locator('[role=alert]')
        .allTextContents()
        .catch(() => []),
    )
  }
  console.log(errors)
  throw error
} finally {
  await browser.close()
}
