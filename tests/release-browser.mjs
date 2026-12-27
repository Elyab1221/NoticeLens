import assert from 'node:assert/strict'
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { base, exe, launch } from './launch.mjs'

export async function releaseBrowser(engine) {
  const mode = process.env.RELEASE_MODE
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(new URL(base).hostname)
  const files = process.env.FELLOWSHIP_PDF || process.env.WORKSHOP_SCAN
  if (!local && files) {
    assert.equal(base, 'https://noticelens-psi.vercel.app')
    assert(['clean', 'installed'].includes(mode))
  }
  if (mode) assert(['clean', 'installed'].includes(mode))
  const options = { viewport: { width: 1440, height: 940 }, timezoneId: 'Africa/Addis_Ababa' }
  const installed = mode === 'installed'
  const profile = installed ? mkdtempSync('test-results/release-') : null
  const browser = profile ? null : await launch(engine)
  const context = profile
    ? await chromium.launchPersistentContext(profile, {
        ...options,
        headless: true,
        executablePath: exe,
        args: ['--disable-os-integration', '--disable-features=WebAppEnableShortcutMenuIcons'],
      })
    : await browser.newContext({ ...options, serviceWorkers: mode === 'clean' ? 'block' : 'allow' })
  const app = { manifestId: base + '/' }
  if (mode) context.setDefaultNavigationTimeout(180000)
  let session
  const rejected = []
  const close = async () => {
    try {
      if (session) await session.send('PWA.uninstall', app).catch(() => {})
      if (browser) await browser.close()
      else await context.close()
    } finally {
      if (
        profile &&
        dirname(realpathSync(profile)) === realpathSync(resolve('test-results')) &&
        /^test-results\/release-[a-zA-Z0-9]+$/.test(profile)
      )
        rmSync(profile, { recursive: true, force: true, maxRetries: 4 })
    }
    assert.deepEqual(rejected, [])
  }
  try {
    let p = context.pages()[0] || (await context.newPage())
    if (!mode) return { p, context, close }
    const sw = await (
      await context.request.get(base + '/sw.js', { headers: { 'Cache-Control': 'no-cache' } })
    ).text()
    const core = JSON.parse(sw.split('CORE=')[1].split(';')[0])
    const ref = core.find((path) => path.includes('/chunks/app/page-'))
    const cache = sw.match(/notice-lens-shell-[a-f0-9-]{36}/)[0]
    // No uploads, AI calls, document contents or account credentials in these runs.
    // The clean browser can request only the published shell and local reader assets.
    await context.route('**/*', (route) => {
      const r = route.request()
      const url = new URL(r.url())
      if (!/^https?:/.test(url.protocol)) return route.continue()
      if (
        r.method() === 'GET' &&
        url.origin === base &&
        !url.search &&
        (core.includes(url.pathname) ||
          ['/api/account', '/api/reminders', '/sw.js'].includes(url.pathname) ||
          /^\/engine\/(?:ocr\.js|(?:amh|eng)\.traineddata|tesseract-core(?:-simd|-relaxedsimd)?-lstm\.wasm\.js|(?:standard_fonts|wasm|cmaps)\/[\w.-]+)$/.test(
            url.pathname,
          ))
      )
        return route.continue()
      rejected.push(r.method() + ' ' + url.hostname)
      return route.abort()
    })
    const first = await p.goto(base + '/#new')
    assert(!first.fromServiceWorker())
    if (installed) {
      await p.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 300000 })
      // Load optional OCR runtime assets with a generated fixture before disconnecting.
      await p.locator('input[type=file]').setInputFiles('test-results/edge-past.png')
      await p.locator('.scan-language select').selectOption('eng')
      await p.getByRole('button', { name: 'Read document', exact: true }).click()
      // Cold installs can still be fetching the OCR runtime or language data.
      await p.locator('.reader, .error[role="alert"]').first().waitFor({ timeout: 780000 })
      assert(await p.locator('.reader').isVisible(), 'OCR setup failed on the generated fixture')
      session = await context.browser().newBrowserCDPSession()
      await session.send('PWA.install', { ...app, installUrlOrBundleUrl: base + '/' })
      await session.send('PWA.changeAppUserSettings', { ...app, displayMode: 'standalone' })
      await p.close()
      await context.setOffline(true)
      const next = context.waitForEvent('page', { timeout: 20000 })
      await session.send('PWA.launch', app)
      p = await next
      await p.locator('a[href="#notice/example"]').first().waitFor()
      assert.equal(await p.evaluate(() => navigator.onLine), false)
      assert.equal(
        await p.evaluate(() =>
          fetch('/api/account', { cache: 'no-store' }).then(
            () => true,
            () => false,
          ),
        ),
        false,
      )
    }
    await p.locator('nav').first().waitFor({ state: 'attached' })
    const loaded = await p.evaluate(async () => ({
      page: performance
        .getEntriesByType('resource')
        .map((r) => new URL(r.name).pathname)
        .find((x) => x.includes('/chunks/app/page-')),
      build: document.documentElement.dataset.build,
      mode: matchMedia('(display-mode: standalone)').matches,
      controlled: !!navigator.serviceWorker?.controller,
      shells: (await caches.keys()).filter((x) => x.startsWith('notice-lens-shell-')),
    }))
    assert.equal(loaded.page, ref)
    assert.equal(loaded.mode, installed)
    assert.equal(loaded.controlled, installed)
    assert.deepEqual(loaded.shells, installed ? [cache] : [])
    if (loaded.build) assert.equal(cache, 'notice-lens-shell-' + loaded.build)
    console.log(mode, base, ref, cache)
    return { p, context, close }
  } catch (e) {
    await close()
    throw e
  }
}
