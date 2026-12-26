import { launch, base, choose, shot } from './launch.mjs'
import assert from 'node:assert/strict'

// A fresh profile must be able to read and search a notice without credentials or a cloud AI request.
const browser = await launch()
const context = await browser.newContext({ viewport: { width: 390, height: 850 } })
const page = await context.newPage()
const traffic = []
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
context.on('request', (request) => {
  if (/\/api\/gemini|generativelanguage\.googleapis\.com/.test(request.url()))
    traffic.push(request.method())
})
const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
try {
  page.setDefaultTimeout(20000)
  await page.goto(base + '/#settings')
  await page.locator('.settings').waitFor()
  assert.equal(await page.locator('input[type=password]').count(), 0)
  await page.locator('a[href="#new"]:visible').first().click()
  await choose(page, 'scholarship.pdf')
  await page.locator('.reader').waitFor()
  await click('Save offline')
  await page.locator('.doc-meta .saved').waitFor()
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await context.setOffline(true)
  await page.reload()
  await page.locator('.ask summary').click()
  await page.getByLabel('Word or phrase').fill('Application  deadline')
  await click('Find passages')
  await page.locator('.ask .fact').click()
  await click('View highlighted passage')
  await page.locator('.source-text mark').waitFor()
  assert.match(await page.locator('.source-text mark').innerText(), /15 March 2027/)
  await shot(page, 'source-phone')
  assert.deepEqual(traffic, [])
  assert.deepEqual(errors, [])
  console.log('Student settings, mobile offline search and highlighting passed without cloud AI')
} catch (e) {
  await shot(page, 'search-failure')
  throw e
} finally {
  await browser.close()
}
