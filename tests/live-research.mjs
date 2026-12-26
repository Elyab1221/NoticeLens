// Optional network test. No notice, credentials or student answers go to providers.
import assert from 'node:assert/strict'
import { launch, base, choose, shot } from './launch.mjs'
const browser = await launch()
const c = await browser.newContext({ viewport: { width: 1430, height: 920 } })
const page = await c.newPage()
page.setDefaultTimeout(20000)
const btn = (name) => page.getByRole('button', { name, exact: true }).first()
const errors = []
const outbound = []
const checks = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('request', (r) => {
  const url = r.url()
  if (url.startsWith('http') && !url.startsWith(base)) outbound.push(url)
  if (url.startsWith(base + '/api/research'))
    checks.push({ url, method: r.method(), body: r.postData(), referer: r.headers()['referer'] || undefined })
})
try {
  await page.goto(base + '/#new')
  await choose(page, 'provider.pdf')
  await btn('Research this opportunity').click()
  await btn('Check a provider page').click()
  const select = page.getByRole('combobox', { name: 'Provider page', exact: true })
  assert.equal(await select.inputValue(), 'gondar')
  assert.equal(checks.length, 0)
  const read = page.getByRole('dialog').getByRole('checkbox')
  const source = page.locator('.public-source .citation')
  const url = await source.getAttribute('href')
  assert.equal(new URL(url).hostname, 'mastercardfdn.org')
  await btn('Check page').click()
  await read.first().waitFor()
  assert.deepEqual(checks, [
    { url: base + '/api/research?page=gondar', method: 'GET', body: null, referer: undefined },
  ])
  assert.equal(await btn('Save with notice offline').isDisabled(), true)
  const title = await page.locator('.public-source h3').innerText()
  const quote = await page.locator('.public-source fieldset span').first().innerText()
  assert.match(title, /University of Gondar/i)
  await read.first().check()
  await shot(page, 'public-review')
  await btn('Save with notice offline').click()
  const label = page.getByText(/Provider page checked/).first()
  await label.waitFor()
  const saved = page.locator('.research .web-quote a').last()
  assert.equal(await saved.getAttribute('href'), url)
  assert.equal(await saved.getAttribute('rel'), 'noopener noreferrer')
  await shot(page, 'public-saved')
  await btn('Check a provider page').click()
  await btn('Check page').click()
  await read.first().waitFor()
  await page.getByText('Previously saved excerpts').click()
  assert.equal(await page.locator('.public-source blockquote').innerText(), quote)
  await read.last().check()
  const updated = await page.locator('.public-source fieldset span').last().innerText()
  assert.notEqual(updated, quote)
  await btn('Replace excerpts').click()
  await page.getByRole('dialog').waitFor({ state: 'detached' })
  assert.equal(await page.getByText(/Provider page checked/).count(), 1)
  await btn('Review source').click()
  assert.equal(await page.getByLabel('Original excerpt').inputValue(), updated)
  await btn('Cancel').click()
  await page.setViewportSize({ width: 360, height: 790 })
  await btn('Check a provider page').click()
  await select.selectOption('attc-2026')
  await btn('Check page').click()
  await read.first().waitFor()
  assert.match(await page.locator('.public-source h3').innerText(), /ATTC/)
  assert.match(
    await page.locator('.public-source [role=status]').innerText(),
    /Published \d{4}-\d\d-\d\d/,
  )
  await shot(page, 'public-mobile')
  assert.equal(
    await page.locator('.dialog').evaluate((el) => el.scrollWidth > el.clientWidth + 1),
    false,
  )
  await btn('Cancel').click()
  await page.route('**/api/research?*', (r) =>
    r.fulfill({ status: 502, json: { error: 'unavailable' } }),
  )
  await btn('Check a provider page').click()
  await btn('Check page').click()
  await page.getByText(/No reliable passages/).waitFor()
  assert.equal(await read.count(), 0)
  await btn('Cancel').click()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await c.setOffline(true)
  await page.reload()
  await page.locator('.category-select select').selectOption('research')
  await label.waitFor()
  assert.ok(await btn('Check a provider page').isDisabled())
  await btn('Review source').click()
  assert.equal(await page.getByLabel('Original excerpt').inputValue(), updated)
  assert.equal(await page.getByLabel('Page title').inputValue(), title)
  assert.equal(await page.getByLabel('Source URL').inputValue(), url)
  assert.deepEqual(errors, [])
  assert.deepEqual(outbound, [])
  const cached = await page.evaluate(async () => {
    const urls = []
    for (const key of await caches.keys())
      for (const req of await (await caches.open(key)).keys())
        if (req.url.includes('/api/')) urls.push(req.url)
    return urls
  })
  assert.deepEqual(cached, [])
  console.log(
    'Live provider selection and citations, explicit replacement, errors, mobile layout, offline recovery and API cache exclusion passed',
  )
} catch (e) {
  await shot(page, 'public-failure').catch(() => {})
  throw e
} finally {
  await browser.close()
}
