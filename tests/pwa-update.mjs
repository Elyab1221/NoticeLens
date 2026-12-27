// Capture the public offline shell from one real build, then run the test
// against the next one. A loopback gateway keeps the origin and IndexedDB.
import { createServer, request } from 'node:http'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { extname } from 'node:path'
import assert from 'node:assert/strict'
import { builtHomePath } from '../scripts/sw.mjs'
import { base as target, launch, choose } from './launch.mjs'

const snapshot = 'test-results/previous-shell/'
const id = (worker) => worker.match(/notice-lens-shell-([a-f0-9-]{36})/)[1]
const assets = (worker) => JSON.parse(worker.split('CORE=')[1].split(';')[0])
if (process.argv.includes('--capture')) {
  mkdirSync(snapshot, { recursive: true })
  const worker = readFileSync('public/sw.js', 'utf8')
  const urls = assets(worker)
  for (const [i, path] of urls.entries()) {
    const file =
      path === '/'
        ? await builtHomePath()
        : path.startsWith('/_next/')
          ? path.replace('/_next/', '.next/')
          : 'public' + path
    writeFileSync(snapshot + i, readFileSync(file))
  }
  writeFileSync(snapshot + 'sw.js', worker)
  console.log('Captured', urls.length, 'public shell assets for', id(worker))
  process.exit(0)
}
const old = readFileSync(snapshot + 'sw.js', 'utf8')
const urls = assets(old)
const upstream = new URL(target)
assert(['127.0.0.1', 'localhost'].includes(upstream.hostname) && upstream.protocol === 'http:')
const current = await (await fetch(target + '/sw.js')).text()
assert.notEqual(
  id(old),
  id(current),
  'Build again and start the new version before testing the upgrade',
)
const type = {
  '': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.mjs': 'application/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
}
let release = 'old'
const gateway = createServer((req, res) => {
  const path = new URL(req.url, upstream).pathname
  const i = urls.indexOf(path)
  if (
    (release === 'old' && (i !== -1 || path === '/sw.js')) ||
    (release === 'mismatch' && path === '/')
  ) {
    res.writeHead(200, { 'Content-Type': type[extname(path)], 'Cache-Control': 'no-store' })
    res.end(path === '/sw.js' ? old : readFileSync(snapshot + i))
    return
  }
  if (release === 'broken' && path === '/mark.svg') {
    res.writeHead(503).end()
    return
  }
  const call = request(
    upstream,
    { method: req.method, path: req.url, headers: { ...req.headers, host: upstream.host } },
    (r) => {
      res.writeHead(r.statusCode, r.headers)
      r.pipe(res)
    },
  )
  call.on('error', () => res.destroy())
  req.pipe(call)
})
await new Promise((r) => gateway.listen(0, '127.0.0.1', r))
const origin = 'http://127.0.0.1:' + gateway.address().port
const browser = await launch()
const ctx = await browser.newContext()
const page = await ctx.newPage()
const errors = []
ctx.on('page', (p) => p.on('pageerror', (e) => errors.push(e.name)))
const btn = (p, name) => p.getByRole('button', { name, exact: true }).first()
const build = (p) => p.locator('html').getAttribute('data-build')
const notice = (p) => p.locator('.update-notice')
const checkFailed = async () => {
  const status = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready
    const result = new Promise((resolve) =>
      registration.addEventListener(
        'updatefound',
        () => {
          const installing = registration.installing
          installing.addEventListener('statechange', () => {
            if (['redundant', 'activated'].includes(installing.state)) resolve(installing.state)
          })
        },
        { once: true },
      ),
    )
    await registration.update()
    return Promise.race([
      result,
      new Promise((resolve) => setTimeout(() => resolve('timeout'), 12000)),
    ])
  })
  assert.equal(status, 'redundant')
  assert.equal(
    await page.evaluate(async (name) => caches.has(name), 'notice-lens-shell-' + id(current)),
    false,
  )
  assert.equal(await notice(page).count(), 0)
}
try {
  await page.goto(origin + '/#new')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  assert.equal(await build(page), id(old))
  await page.evaluate(async () => {
    await caches.open('unrelated-cache')
  })
  await choose(page, 'scholarship.pdf')
  await btn(page, 'Save offline').click()
  await page.locator('.doc-meta .saved').waitFor()
  const savedURL = page.url()
  const draft = await ctx.newPage()
  await draft.setViewportSize({ width: 360, height: 780 })
  await draft.goto(origin + '/#new')
  await btn(draft, 'Paste notice text').click()
  const text = draft.getByRole('textbox', { name: 'Notice text', exact: true })
  const input = 'Keep this unsaved application draft.'
  await text.fill(input)
  release = 'mismatch'
  await checkFailed()
  release = 'broken'
  await checkFailed()
  await ctx.setOffline(true)
  await page.reload()
  await page.locator('.doc-meta .saved').waitFor()
  assert.equal(await build(page), id(old))
  assert.equal(await text.inputValue(), input)
  console.log('Stale HTML and incomplete download rejected, prior shell still works offline')
  release = 'new'
  await ctx.setOffline(false)
  await notice(page).waitFor()
  await notice(draft).waitFor()
  assert.equal(await draft.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  assert.equal(await text.inputValue(), input)
  assert(await btn(draft, 'Refresh app').isDisabled())
  assert.equal(await build(page), id(old))
  await btn(draft, 'Later').click()
  assert.equal(await notice(draft).count(), 0)
  await draft.evaluate(() => {
    location.hash = 'settings'
  })
  assert(await btn(draft, 'Refresh to update').isDisabled())
  await ctx.setOffline(true)
  await btn(page, 'Refresh app').click()
  await page.waitForFunction((id) => document.documentElement.dataset.build === id, id(current))
  await page.locator('.doc-meta .saved').waitFor()
  assert.equal(page.url(), savedURL)
  assert.equal(await notice(page).count(), 0)
  assert(await page.evaluate(() => caches.has('unrelated-cache')))
  await draft.evaluate(() => {
    location.hash = 'new'
  })
  assert.equal(await text.inputValue(), input)
  await page.evaluate(() => {
    location.hash = 'settings'
  })
  await page.locator('.app-version').waitFor()
  assert(await btn(page, 'Check for updates').isDisabled())
  await ctx.setOffline(false)
  await btn(page, 'Check for updates').click()
  await page.getByText('Up to date.', { exact: true }).waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'Reconnect, mobile draft protection, Later, offline refresh, saved file, Settings and cache isolation passed',
  )
} finally {
  await browser.close()
  gateway.closeAllConnections()
  gateway.close()
}
