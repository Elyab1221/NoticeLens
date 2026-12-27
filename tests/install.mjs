import { chromium } from 'playwright-core'
import { base as target, exe, choose } from './launch.mjs'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { createServer, request } from 'node:http'

// Give the local test app its own disposable origin. Once the app is
// installed we close this listener too, including service-worker connections.
// No changes to the developer's network or running Next server are needed.
const upstream = new URL(target)
const local =
  upstream.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(upstream.hostname)
const gateway = local
  ? createServer((req, res) => {
      const forward = request(
        upstream,
        { method: req.method, path: req.url, headers: { ...req.headers, host: upstream.host } },
        (reply) => {
          res.writeHead(reply.statusCode, reply.headers)
          reply.pipe(res)
        },
      )
      forward.on('error', () => res.destroy())
      req.pipe(forward)
    })
  : null
if (gateway) await new Promise((resolve) => gateway.listen(0, '127.0.0.1', resolve))
const base = gateway ? 'http://127.0.0.1:' + gateway.address().port : target
async function disconnect() {
  if (!gateway?.listening) return
  await new Promise((resolve) => {
    gateway.close(resolve)
    gateway.closeAllConnections()
  })
  await assert.rejects(fetch(base, { cache: 'no-store' }), /fetch failed/)
}
async function checkOffline(win) {
  const state = await win.evaluate(async () => {
    const connected = await fetch('/api/offline-probe?' + Date.now(), { cache: 'no-store' }).then(
      () => true,
      () => false,
    )
    return {
      online: navigator.onLine,
      connected,
      worker: !!navigator.serviceWorker.controller,
      standalone: matchMedia('(display-mode: standalone)').matches,
    }
  })
  assert.deepEqual(state, { online: false, connected: false, worker: true, standalone: true })
}
const profile = mkdtempSync('test-results/pwa-')
const launch = (offline) =>
  chromium.launchPersistentContext(profile, {
    offline,
    executablePath: exe,
    headless: true,
    timezoneId: 'Africa/Addis_Ababa',
    args: ['--disable-os-integration', '--disable-features=WebAppEnableShortcutMenuIcons'],
  })
let context = await launch(false)
let installed = false
let browserSession
const app = { manifestId: base + '/' }
try {
  await context.clock.setFixedTime(new Date('2027-03-10T12:00:00+03:00'))
  const p = context.pages()[0] || (await context.newPage())
  p.setDefaultTimeout(18000)
  const s = await context.newCDPSession(p)
  await p.goto(base + '/#new')
  await p.waitForFunction(() => !!navigator.serviceWorker.controller)
  const errors = await s.send('Page.getInstallabilityErrors')
  console.log('Installability checks', errors)
  assert.deepEqual(errors.installabilityErrors, [])
  assert.deepEqual((await s.send('Page.getAppManifest')).errors, [])
  await choose(p, 'scholarship.pdf')
  await p.getByText('Save offline', { exact: true }).click()
  await p.waitForSelector('.doc-meta .saved')
  browserSession = await context.browser().newBrowserCDPSession()
  await browserSession.send('PWA.install', { ...app, installUrlOrBundleUrl: base + '/' })
  installed = true
  await browserSession.send('PWA.changeAppUserSettings', { ...app, displayMode: 'standalone' })
  const open = async () => {
    const event = context.waitForEvent('page', { timeout: 12000 })
    await browserSession.send('PWA.launch', app)
    const win = await event
    await win.waitForSelector('.list-item a', { timeout: 15000 })
    return win
  }
  const first = await open()
  assert.equal(await first.locator('.reminder-banner').count(), 0)
  await first.close()
  await p.goto('about:blank')
  await context.setOffline(true)
  await disconnect()
  await context.close()
  context = await launch(true)
  browserSession = await context.browser().newBrowserCDPSession()
  await context.clock.setFixedTime(new Date('2027-03-14T12:00:00+03:00'))
  const next = await open()
  await checkOffline(next)
  console.log('Standalone app window verified after a full offline browser restart')
  await next.locator('.reminder-banner').getByText('Due tomorrow').waitFor({ timeout: 10000 })
  await next.locator('.reminder-bell').click()
  await next.locator('.reminder-list a').first().click()
  await next.locator('.fact.date').first().click()
  await next.locator('.source-text mark').waitFor()
  await next.locator('.reminder-banner .icon-btn').click()
  await next.locator('.reminder-banner').waitFor({ state: 'detached' })
  await next.waitForSelector('.reader')
  const selector = next.locator('.category-select select')
  if (await selector.isVisible()) await selector.selectOption('tasks')
  else await next.getByRole('button', { name: 'Checklist', exact: true }).first().click()
  await next.locator('input[type=checkbox]').first().check()
  await next.waitForSelector('.task.done')
  await next.close()
  const reopened = await open()
  await checkOffline(reopened)
  assert.equal(await reopened.locator('.reminder-banner').count(), 0)
  await reopened.locator('nav a[href="#opportunities"]').click()
  await reopened.getByLabel('Search opportunities').fill('Scholarship')
  await reopened.locator('.opportunity-row .roadmap-link').click()
  await reopened.locator('.task.done').waitFor()
  assert.ok(await reopened.locator('.task input').first().isChecked())
  await reopened.close()
  console.log(
    'Installed app relaunched offline with reminder catch-up, evidence, dismissal and working checklist',
  )
} catch (e) {
  const win = context.pages().at(-1)
  await win?.screenshot({ path: 'test-results/install-failure.png' }).catch(() => {})
  console.log('Install test error', e.message.slice(0, 300))
  process.exitCode = 1
} finally {
  if (installed && browserSession)
    await browserSession
      .send('PWA.uninstall', app)
      .catch((e) => console.log(e.message.slice(0, 80)))
  await context.close().catch(() => {})
  if (gateway?.listening) gateway.close()
}
