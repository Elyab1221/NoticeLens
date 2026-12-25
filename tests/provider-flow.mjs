import { launch, base, choose, shot } from './launch.mjs'
import assert from 'node:assert/strict'
// Controlled transport, only in this isolated browser. No real credentials or
// requests to a provider. The production server has no fixture mode.
const b = await launch()
const c = await b.newContext({ viewport: { width: 390, height: 850 } })
const key = 'AQ.only-for-a-browser-test'
const summary = 'The scholarship is for eligible students.'
const translated = 'የትምህርት ዕድሉ ብቁ ለሆኑ ተማሪዎች ነው።'
const quote = 'The application deadline is 15 March 2027.'
const calls = []
const failures = []
c.on('page', (p) => p.on('pageerror', (e) => failures.push(e.message)))
let page = await c.newPage()
const action = (label) => page.getByRole('button', { name: label, exact: true }).first().click()
const section = async (id) => page.locator('.category-select select').selectOption(id)
let responseGate
async function sendInBackground() {
  let release
  responseGate = new Promise((resolve) => {
    release = resolve
  })
  try {
    await action('Send to Gemini')
    await page.locator('.reader .processing').filter({ hasText: 'Waiting for Gemini' }).waitFor()
    await page.locator('a[href="#settings"]:visible').first().click()
    await page
      .locator('.scan-line')
      .getByText(/Waiting for Gemini/)
      .waitFor()
  } finally {
    release()
  }
  await page.locator('.scan-line').getByText('Gemini response ready').waitFor()
  assert(page.url().endsWith('#settings'))
  await page.locator('.scan-line a').click()
  await page.locator('.reader').waitFor()
}
await c.route('**/api/gemini', async (route) => {
  const r = route.request()
  if (r.method() === 'GET')
    return route.fulfill({ json: { configured: false, model: 'Test model' } })
  const d = r.postDataJSON()
  calls.push(d.action)
  assert.equal(r.headers()['x-session-key'], key)
  assert.equal(r.headers()['x-noticelens'], 'consent')
  assert(!('file' in d))
  if (d.action === 'test') return route.fulfill({ json: { ok: true, model: 'Test model' } })
  await responseGate
  if (d.action === 'analyze')
    return route.fulfill({
      json: {
        title: 'University Scholarship Notice',
        facts: [],
        language: 'en',
        summary,
        explanation: 'Read the document for details.',
        missing: [],
        dropped: 0,
        category: 'Scholarship',
      },
    })
  if (d.action === 'translate') return route.fulfill({ json: { translated } })
  if (d.action === 'ask' && d.question === 'can i register if i am grade 12')
    return route.fulfill({ json: { answer: '', sources: [{ page: 2, quote }] } })
  if (d.action === 'ask')
    return route.fulfill({ json: { answer: '15 March 2027', sources: [{ page: 2, quote }] } })
  throw Error('unexpected operation')
})
try {
  page.setDefaultTimeout(15000)
  await page.goto(base + '/#settings')
  await page.locator('input[type=password]').fill(key)
  await action('Test connection')
  await page.getByText('Connected to Test model').waitFor()
  await page.locator('a[href="#new"]').first().click()
  await choose(page, 'scholarship.pdf')
  await action('Analyze with Gemini')
  assert.deepEqual(calls, ['test'])
  await sendInBackground()
  await page.locator('p.summary').waitFor()
  await action('Save offline')
  await page.locator('.doc-meta .saved').waitFor()
  await page.locator('.ask summary').click()
  await page.locator('textarea').fill('can i register if i am grade 12')
  await action('Ask Gemini')
  await action('Send to Gemini')
  await page
    .locator('.ask')
    .getByText(/couldn’t verify a direct answer/)
    .waitFor()
  await page.locator('.ask .fact').waitFor()
  await page.locator('textarea').fill('When is the deadline?')
  await action('Ask Gemini')
  await sendInBackground()
  await page.locator('.ask .fact').click()
  await page.locator('.evidence-panel').waitFor()
  await section('translate')
  await action('Translate to Amharic')
  await sendInBackground()
  await page.getByText(translated).waitFor()
  assert.equal(
    await page.evaluate(
      (k) => JSON.stringify(localStorage).includes(k) || JSON.stringify(sessionStorage).includes(k),
      key,
    ),
    false,
  )
  const values = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const r = indexedDB.open('noticelens')
        r.onsuccess = () => {
          const q = r.result.transaction('notices').objectStore('notices').getAll()
          q.onsuccess = () => resolve(JSON.stringify(q.result))
        }
      }),
  )
  assert(!values.includes(key))
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
  await page.close()
  await c.setOffline(true)
  page = await c.newPage()
  await page.goto(base + '/#overview')
  await page.locator('.list-item a').first().click()
  await page.locator('p.summary').waitFor()
  await section('translate')
  await page.getByText(translated).waitFor()
  await section('dates')
  await page.locator('.fact.date').first().click()
  await action('View highlighted passage')
  await page.waitForSelector('.source-text mark')
  await shot(page, 'source-phone')
  await action('Analysis')
  await section('tasks')
  await page.locator('input[type=checkbox]').first().check()
  await page.waitForSelector('.task.done')
  await page.locator('a[href="#notices"]').first().click()
  await page.getByRole('searchbox').fill('ተማሪዎች')
  await page.waitForSelector('.list-item')
  await c.setOffline(false)
  await page.locator('a[href="#settings"]').first().click()
  assert.equal(await page.locator('input[type=password]').inputValue(), '')
  assert.deepEqual(calls, ['test', 'analyze', 'ask', 'ask', 'translate'])
  assert.deepEqual(failures, [])
  console.log(
    'Fixture transport passed: key lifetime, consent, background analysis, Q&A, translation, offline reading, evidence, checklist and translation search',
  )
} catch (e) {
  await shot(page, 'provider-failure').catch(() => {})
  throw e
} finally {
  await b.close()
}
