import { base, launch, choose, shot } from './launch.mjs'
import assert from 'node:assert/strict'
const browser = await launch()
const errors = []
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  reducedMotion: 'reduce',
})
let calls = 0
context.on('request', (req) => {
  if (req.url().includes('/api/gemini') && req.method() === 'POST') calls++
})
context.on('page', (p) => {
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 110)))
  p.on('console', (m) => {
    if (m.type() === 'error') console.log('console', m.text().slice(0, 100))
  })
  p.setDefaultTimeout(12000)
})
let page = await context.newPage()
const button = (name) => page.getByRole('button', { name, exact: true }).first()
const text = (s) => page.getByText(s, { exact: true }).first()
const open = async (hash) => {
  await page.evaluate((h) => {
    location.hash = h
  }, hash)
}
const shotAt = async (name) => shot(page, name)
try {
  await page.goto(base + '/#new')
  await page.waitForSelector('.drop')
  for (const f of ['invalid.pdf', 'empty.jpg', 'broken.pdf', 'long.pdf']) {
    await page.locator('input[type=file]').setInputFiles('test-results/' + f)
    await page.locator('.error').waitFor()
    console.log(f, (await page.locator('.error').first().innerText()).slice(0, 80))
  }
  await choose(page, 'blank.png')
  await page.locator('.error').waitFor({ timeout: 35000 })
  console.log('blank', await page.locator('.error').first().innerText())
  await button('Remove').click()
  await choose(page, 'scholarship.pdf')
  await page.locator('.reader').waitFor()
  await page.locator('canvas:visible').waitFor()
  await shotAt('reader')
  assert.equal(calls, 0)
  assert.equal(await button('Analyze with Gemini').count(), 0)
  await page.locator('.ask summary').click()
  const query = page.getByLabel('Word or phrase')
  await query.fill('absent item')
  await button('Find passages').click()
  await page.getByText(/No matching passage. Try/).waitFor()
  await query.fill('ReCommendation')
  await button('Find passages').click()
  await page.locator('.ask .fact').first().click()
  await page.locator('.source-text mark').waitFor()
  assert.match(await page.locator('.source-text mark').innerText(), /recommendation/)
  assert.match(await page.locator('.page-control').innerText(), /2 \/ 2/)
  assert.equal(calls, 0)
  await button('Save offline').click()
  await text('Saved on this device').waitFor()
  await button('Dates').click()
  await page.locator('.fact.date').first().click()
  await page.locator('.source-text mark').waitFor()
  assert.equal(
    await page.locator('.source-text mark').textContent(),
    'The application deadline is 15 March 2027.',
  )
  await shotAt('evidence')
  await button('Checklist').click()
  const checks = page.locator('input[type=checkbox]')
  await checks.first().check()
  await page.waitForFunction(() => document.querySelector('.task.done'))
  console.log('tasks', await checks.count())
  await open('overview')
  await page.locator('.list-item').first().waitFor()
  await shotAt('saved')
  console.log('deadlines', await page.locator('.deadline').count())
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  const urls = await page.evaluate(async () =>
    Promise.all(
      (await caches.keys()).map(async (k) =>
        (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname),
      ),
    ),
  )
  assert(!urls.flat().some((p) => /^\/api\/|scholarship|\.pdf$|blob:/.test(p)))
  console.log('static cache', urls.flat().length)
  await page.close()
  await context.setOffline(true)
  page = await context.newPage()
  await page.goto(base + '/#home/demo')
  await page.getByRole('tab', { name: 'Translation' }).click()
  await page.locator('.passage-pair [lang=am] p').waitFor()
  await page.locator('.maker-story img').evaluate((img) => img.decode())
  assert.match(await page.locator('.passage-pair [lang=am] p').innerText(), /15 ማርች 2027 እ\.ኤ\.አ\./)
  await page.getByRole('tab', { name: 'Checklist' }).click()
  await page.locator('.demo-task input').first().check()
  await page.getByRole('link', { name: 'Open in reader' }).click()
  await page.locator('.reader .task.done').waitFor()
  console.log('Offline landing story, translation and sample checklist passed')
  await open('offline')
  await page.getByRole('searchbox').fill('recommendation')
  await page.locator('.list-item a').first().click()
  await page.locator('.reader canvas:visible').waitFor()
  await button('Checklist').click()
  assert.equal(await page.locator('.task.done').count(), 1)
  await page.locator('input[type=checkbox]').last().check()
  await page.waitForFunction(() => document.querySelectorAll('.task.done').length === 2)
  await page.reload()
  await button('Checklist').click()
  await page.waitForFunction(() => document.querySelectorAll('.task.done').length === 2)
  await button('Evidence').click()
  await page.locator('.fact').first().click()
  await page.locator('.source-text mark').waitFor()
  await shotAt('offline')
  await button('Remove notice').click()
  await button('Cancel').click()
  await button('Remove notice').click()
  await button('Remove permanently').click()
  await text('No notices saved yet').waitFor()

  // The online blank-image check already loaded the scanner and both language files.
  // The production worker should make that reader available offline as well.
  await open('new')
  await page.locator('input[type=file]').setInputFiles('test-results/amharic.jpg')
  await page.locator('.scan-language select').selectOption('amh')
  await button('Read document').click()
  await page.locator('.reader .media img').waitFor({ timeout: 35000 })
  assert.match(await page.locator('.reader-heading h1').innerText(), /ማስታወቂያ/)
  await button('Save offline').click()
  await page.locator('.doc-meta .saved').waitFor()
  await page.reload()
  await page.waitForFunction(() => document.querySelector('.reader .media img')?.naturalWidth > 0)
  await button('Remove notice').click()
  await button('Remove permanently').click()
  await text('No notices saved yet').waitFor()
  console.log('Offline Amharic-only OCR, original image, reload and removal passed')
  await context.setOffline(false)
  assert.equal(calls, 0)
  console.log('offline read, search, checklist, delete and no reconnect upload passed')
  assert.deepEqual(errors, [])
} catch (e) {
  await shotAt('failure').catch(() => {})
  console.log(
    'failure page',
    page.url(),
    errors,
    (
      await page
        .locator('main')
        .innerText()
        .catch(() => '')
    ).slice(0, 650),
  )
  throw e
} finally {
  await browser.close()
}
