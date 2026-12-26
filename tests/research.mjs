import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { launch, base, choose, shot } from './launch.mjs'
const b = await launch()
const c = await b.newContext({ viewport: { width: 1440, height: 960 } })
const p = await c.newPage()
p.setDefaultTimeout(15000)
const btn = (name) => p.getByRole('button', { name, exact: true }).first()
const errors = []
const external = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('request', (r) => {
  if (r.url().startsWith('http') && !r.url().startsWith(base)) external.push(r.url())
})
try {
  await p.goto(base + '/#new')
  await choose(p, 'scholarship.pdf')
  await btn('Research this opportunity').click()
  await p.locator('.research-search summary').click()
  await p.getByLabel('Opportunity and provider').fill('Scholarship')
  assert.equal(await p.locator('.research-search a').count(), 3)
  await p.locator('.research-search summary').click()
  await btn('Add source').click()
  await p.getByLabel('Source URL').fill('https://scholarship.example/applications')
  await p.getByLabel('Page title').fill('Fictional scholarship update')
  await p
    .getByLabel('Original excerpt')
    .fill(
      'Minimum GPA: 3.8.\nApplication deadline: 20 March 2027.\nSubmit your application online.',
    )
  await btn('Save with notice offline').click()
  await p.getByText('Possible requirement conflict').waitFor()
  await p.getByText('Possible deadline conflict').waitFor()
  await shot(p, 'research-report')
  await btn('Compare timeline').click()
  await p.locator('.timeline a').filter({ hasText: 'Web research' }).waitFor()
  assert.match(await p.locator('.timeline a').first().getAttribute('href'), /scholarship.example/)
  await btn('Research').click()
  if (existsSync('test-results/public-gondar.html')) {
    await btn('Add source').click()
    await p
      .locator('input[aria-label="Source file"]')
      .setInputFiles('test-results/public-gondar.html')
    await p.getByText(/Review the imported text/).waitFor()
    assert.equal(
      await p.getByLabel('Page title').inputValue(),
      'University of Gondar | Mastercard Foundation',
    )
    const link = await p.getByLabel('Source URL').inputValue()
    assert.match(link, /^https:\/\/mastercardfdn.org\//)
    await btn('Save source').click()
    await p
      .getByText('University of Gondar | Mastercard Foundation', { exact: true })
      .first()
      .waitFor()
    const source = p.locator('.web-quote a').filter({ hasText: 'mastercardfdn.org' }).last()
    assert.equal(await source.getAttribute('href'), link)
    assert.equal(await source.getAttribute('rel'), 'noopener noreferrer')
    console.log('Real saved public HTML metadata and source URL passed')
  }
  assert.deepEqual(external, [])
  await p.waitForFunction(() => !!navigator.serviceWorker.controller)
  await c.setOffline(true)
  await p.setViewportSize({ width: 375, height: 840 })
  await p.reload()
  await p.locator('.category-select select').selectOption('research')
  await p.getByText('Possible requirement conflict').waitFor()
  await p.locator('.research-search summary').click()
  assert.equal(await p.locator('.research-search a').count(), 0)
  await shot(p, 'research-phone')
  await btn('Review source').click()
  await btn('Remove source').click()
  await p.getByRole('dialog').getByRole('button', { name: 'Remove source' }).click()
  await p.getByText('Possible requirement conflict').waitFor({ state: 'detached' })
  await p.locator('.category-select select').selectOption('dates')
  assert.equal(await p.locator('.timeline a').filter({ hasText: 'scholarship.example' }).count(), 0)
  assert.deepEqual(errors, [])
  console.log(
    'Explicit search, citation links, source differences, offline report and deletion passed',
  )
} catch (e) {
  await shot(p, 'research-failure').catch(() => {})
  console.log(errors)
  throw e
} finally {
  await b.close()
}
