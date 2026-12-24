import { launch, base, shot } from './launch.mjs'
import assert from 'node:assert/strict'

// Real image recognition, using only synthetic screenshots. The browser intercepts
// key checks so credentials and notice data can never go to an external service.
const browser = await launch()
const context = await browser.newContext({
  serviceWorkers: 'block',
  viewport: { width: 1280, height: 860 },
})
const errors = []
const calls = []
const languages = []
const key = 'test-only-session-value'
context.on('page', (page) => page.on('pageerror', (err) => errors.push(err.message)))
context.on('request', (r) => {
  if (r.url().endsWith('.traineddata')) languages.push(new URL(r.url()).pathname)
})
await context.route('**/api/gemini', async (route) => {
  const req = route.request()
  if (req.method() === 'GET')
    return route.fulfill({ json: { configured: false, model: 'Test model' } })
  const data = req.postDataJSON()
  calls.push(data)
  if (req.headers()['x-session-key'] !== key)
    return route.fulfill({ status: 401, json: { error: 'credentials' } })
  return route.fulfill({ json: { ok: true, model: 'Test model' } })
})
const page = await context.newPage()
page.setDefaultTimeout(45000)
const button = (name) => page.getByRole('button', { name, exact: true })
const visit = async (hash, selector) => {
  await page.evaluate((h) => {
    location.hash = h
  }, hash)
  await page.locator(selector).first().waitFor()
}
async function paste(buffer) {
  await page.evaluate(async (encoded) => {
    const bytes = Uint8Array.from(atob(encoded), (x) => x.charCodeAt(0))
    const data = new DataTransfer()
    data.items.add(new File([bytes], 'image.png', { type: 'image/png' }))
    document.body.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
    )
  }, buffer.toString('base64'))
}
const checkWidth = async () =>
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))
try {
  const fixture = await browser.newPage({
    viewport: { width: 390, height: 320 },
    deviceScaleFactor: 1,
  })
  const screenshots = {}
  for (const mode of ['light', 'dark']) {
    await fixture.setContent(
      '<body style="background:' +
        (mode === 'light' ? '#fff;color:#161616' : '#21232d;color:#f7f7f8') +
        ';font:11px/1.5 Arial;padding:9px"><h2>University Scholarship Notice</h2><p>Full-time students must have a minimum GPA of 3.5.</p><p>Submit a transcript and one letter of recommendation.</p><p>The application deadline is 15 March 2027.</p></body>',
    )
    screenshots[mode] = await fixture.screenshot()
  }
  await fixture.close()
  await page.goto(base + '/#new')
  await page.locator('.drop').waitFor()
  await shot(page, 'screenshot-start')
  await paste(screenshots.dark)
  await page.locator('.upload-review').waitFor()
  await page.locator('.scan-language select').selectOption('eng')
  await visit('settings', '.settings')
  await page.locator('.scan-line a').click()
  await page.locator('.upload-review').waitFor()
  assert.equal(await page.locator('.scan-language select').inputValue(), 'eng')
  await visit('overview', '.upload-review')
  await checkWidth()
  await shot(page, 'screenshot-selected')
  // Hold the worker script until Settings is visible to guarantee a section change mid-scan.
  let release
  const gate = new Promise((resolve) => {
    release = resolve
  })
  await page.route(
    '**/engine/ocr.js',
    async (route) => {
      await gate
      await route.continue().catch(() => {})
    },
    { times: 1 },
  )
  await button('Read document').click()
  await page.locator('.processing').waitFor()
  await visit('settings', '.settings')
  await page
    .locator('.scan-line')
    .getByText(/View progress/)
    .waitFor()
  release()
  await page.getByText(/Reading complete/).waitFor()
  assert(page.url().endsWith('#settings'))
  assert(languages.some((lang) => lang.endsWith('eng.traineddata')))
  assert(!languages.some((lang) => lang.endsWith('amh.traineddata')))
  assert.deepEqual(calls, [])
  await page.locator('.scan-line a').click()
  await page.locator('.reader').waitFor()
  await page.locator('.fact.date').first().click()
  await page.locator('.source-text mark').waitFor()
  assert.match(await page.locator('.source-text mark').innerText(), /15 March 2027/)
  console.log(
    'Dark screenshot pasted, language choice and preview retained, scan completed in Settings, source date verified',
  )
  await visit('new', '.drop')
  await page.setViewportSize({ width: 360, height: 790 })
  await page.locator('input[type=file]').setInputFiles({
    name: 'Scholarship screenshot.png',
    mimeType: 'image/png',
    buffer: screenshots.light,
  })
  await page.locator('.upload-review').waitFor()
  await checkWidth()
  await shot(page, 'screenshot-mobile')
  await button('Read document').click()
  await button('Cancel').first().click()
  await page.locator('.drop').waitFor()
  await paste(screenshots.light)
  await button('Read document').click()
  await button('Discard and continue').waitFor()
  await button('Discard and continue').click()
  await page.locator('.fact.date').first().waitFor()
  assert(languages.some((lang) => lang.endsWith('amh.traineddata')))
  assert.deepEqual(calls, [])
  console.log(
    'Light screenshot, cancellation, retry, bilingual scan and unsaved notice protection passed',
  )
  await button('Analyze with Gemini').click()
  await button('Use my Gemini API key').click()
  await page.locator('input[type=password]').fill(key)
  await button('Test connection').click()
  await page.getByText('Connected to Test model').waitFor()
  assert.equal(await page.locator('input[type=password]').inputValue(), '')
  await checkWidth()
  await shot(page, 'screenshot-key-mobile')
  await button('Done').click()
  await button('Personal key active · Manage').waitFor()
  await button('Cancel').click()
  await visit('new', '.drop')
  await button('Personal key active · Manage').click()
  assert.equal(await page.locator('input[type=password]').inputValue(), '')
  await page.locator('input[type=password]').fill('rejected-testing-key')
  await button('Test connection').click()
  await page.locator('.key-form [role=alert]').waitFor()
  assert.equal(await page.locator('.active-key').count(), 1)
  await button('Clear key').click()
  await page.getByText('Session key cleared.').waitFor()
  await button('Done').click()
  await button('Use my Gemini API key').click()
  await page.locator('input[type=password]').fill(key)
  await button('Test connection').click()
  await page.getByText('Connected to Test model').waitFor()
  await button('Done').click()
  assert.deepEqual(calls, [{ action: 'test' }, { action: 'test' }, { action: 'test' }])
  assert.equal(
    await page.evaluate((k) => JSON.stringify([sessionStorage, localStorage]).includes(k), key),
    false,
  )
  await page.reload()
  await button('Use my Gemini API key').waitFor()
  assert.equal(await page.locator('.upload-review').count(), 0)
  assert.deepEqual(errors, [])
  console.log(
    'Consent and uploader key controls, rejected replacement, clear, reload and test-only request bodies passed',
  )
} catch (error) {
  await shot(page, 'screenshot-test-failure')
  throw error
} finally {
  await browser.close()
}
